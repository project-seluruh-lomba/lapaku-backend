import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrderStatus, Prisma, ShopStatus } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { assertPhoneVerified } from '../common/utils/phone-verification';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReportReviewDto } from './dto/report-review.dto';

const REVIEW_FOLDER = 'ratis/reviews';
/** Ulasan otomatis disembunyikan dari etalase setelah mencapai jumlah laporan ini. */
const AUTO_HIDE_REPORT_THRESHOLD = 3;
const ACTIVE_REVIEW = 'aktif';
const HIDDEN_REVIEW = 'disembunyikan';

/** Nama tersamar untuk tampilan publik: "Budi S." dari "Budi Santoso". */
function maskCustomerName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Pembeli';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1].charAt(0).toUpperCase()}.`;
}

@Injectable()
export class ReviewsService {
  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  private cloudinaryConfig() {
    const read = (key: string) =>
      (this.config?.get<string>(key) ?? process.env[key] ?? '').trim();
    const cloudName = read('CLOUDINARY_CLOUD_NAME');
    const apiKey = read('CLOUDINARY_API_KEY');
    const apiSecret = read('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) return null;
    return { cloudName, apiKey, apiSecret };
  }

  /** Hitung ulang agregat rating produk dari ulasan aktif (P18). */
  private async recomputeRating(
    tx: Prisma.TransactionClient,
    productId: string,
  ): Promise<void> {
    const aggregate = await tx.productReview.aggregate({
      where: { productId, status: ACTIVE_REVIEW },
      _avg: { rating: true },
      _count: { _all: true },
    });
    await tx.product.update({
      where: { id: productId },
      data: {
        ratingAvg: aggregate._avg.rating ?? 0,
        ratingCount: aggregate._count._all,
      },
    });
  }

  private serializeReview(review: {
    id: string;
    productId: string;
    rating: number;
    comment: string | null;
    imageUrl: string | null;
    status: string;
    createdAt: Date;
    customer?: { name: string } | null;
  }) {
    return {
      id: review.id,
      productId: review.productId,
      rating: review.rating,
      comment: review.comment,
      imageUrl: review.imageUrl,
      status: review.status,
      createdAt: review.createdAt,
      maskedName: maskCustomerName(review.customer?.name ?? 'Pembeli'),
    };
  }

  /**
   * Buat ulasan (P18): hanya pelanggan pemilik pesanan `selesai`
   * (pesanan antar wajib sudah dikonfirmasi diterima), satu ulasan per
   * baris pesanan. Akun Google tanpa HP terverifikasi ikut tergate (P19).
   */
  async createReview(customerId: string, dto: CreateReviewDto) {
    const customer = await this.prisma.user.findUnique({
      where: { id: customerId },
      select: { id: true, name: true, googleSub: true, phoneVerifiedAt: true },
    });
    if (!customer) throw new UnauthorizedException('Sesi tidak valid');
    assertPhoneVerified(customer, 'menulis ulasan');

    const order = await this.prisma.order.findFirst({
      where: { id: dto.orderId, customerId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Pesanan tidak ditemukan');
    if (order.status !== OrderStatus.selesai) {
      throw new BadRequestException(
        'Ulasan hanya dapat ditulis untuk pesanan yang sudah selesai.',
      );
    }
    if (order.fulfillment === 'antar' && !order.receivedConfirmedAt) {
      throw new BadRequestException(
        'Konfirmasi dulu penerimaan pesanan antar ini sebelum memberi ulasan.',
      );
    }
    const item = order.items.find((entry) => entry.productId === dto.productId);
    if (!item) {
      throw new BadRequestException(
        'Produk ini tidak ada di pesanan tersebut.',
      );
    }
    const existing = await this.prisma.productReview.findUnique({
      where: { orderItemId: item.id },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        'Produk ini sudah kamu ulas untuk pesanan tersebut.',
      );
    }

    if (dto.imageUrl) {
      const cloudinary = this.cloudinaryConfig();
      if (!cloudinary) {
        throw new ServiceUnavailableException(
          'Upload foto ulasan belum dikonfigurasi (Cloudinary)',
        );
      }
      const prefix = `https://res.cloudinary.com/${cloudinary.cloudName}/image/upload/`;
      if (!dto.imageUrl.startsWith(prefix)) {
        throw new BadRequestException('URL foto ulasan tidak valid');
      }
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const review = await tx.productReview.create({
        data: {
          productId: dto.productId,
          customerId,
          orderId: order.id,
          orderItemId: item.id,
          rating: dto.rating,
          comment: dto.comment?.trim() || null,
          imageUrl: dto.imageUrl ?? null,
        },
        include: { customer: { select: { name: true } } },
      });
      await this.recomputeRating(tx, dto.productId);
      return review;
    });
    return { data: this.serializeReview(created) };
  }

  /** Daftar ulasan aktif satu produk + ringkasan untuk halaman detail (P18). */
  async listForProduct(shopSlug: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        isActive: true,
        shop: { slug: shopSlug, status: ShopStatus.aktif },
      },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Produk tidak ditemukan');

    const [reviews, grouped] = await Promise.all([
      this.prisma.productReview.findMany({
        where: { productId, status: ACTIVE_REVIEW },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { customer: { select: { name: true } } },
      }),
      this.prisma.productReview.groupBy({
        by: ['rating'],
        where: { productId, status: ACTIVE_REVIEW },
        _count: { _all: true },
      }),
    ]);

    const distribution = [0, 0, 0, 0, 0];
    let total = 0;
    let weighted = 0;
    for (const row of grouped) {
      const index = 5 - row.rating;
      const count = row._count._all;
      if (index >= 0 && index < distribution.length) distribution[index] = count;
      total += count;
      weighted += row.rating * count;
    }
    const average = total > 0 ? Math.round((weighted / total) * 100) / 100 : 0;

    return {
      data: reviews.map((review) => this.serializeReview(review)),
      meta: { total, average, distribution },
    };
  }

  /**
   * Laporkan ulasan (P18): satu laporan per pelapor; ulasan yang mencapai
   * ambang laporan disembunyikan dari etalase dan ratingnya dihitung ulang.
   */
  async reportReview(
    reporterId: string,
    reviewId: string,
    dto: ReportReviewDto,
  ) {
    const review = await this.prisma.productReview.findUnique({
      where: { id: reviewId },
      select: { id: true, customerId: true, productId: true, status: true },
    });
    if (!review) throw new NotFoundException('Ulasan tidak ditemukan');
    if (review.customerId === reporterId) {
      throw new BadRequestException(
        'Kamu tidak dapat melaporkan ulasanmu sendiri.',
      );
    }

    const already = await this.prisma.reviewReport.findUnique({
      where: { reviewId_reporterId: { reviewId, reporterId } },
      select: { id: true },
    });
    const reason = dto.reason?.trim() || null;
    await this.prisma.reviewReport.upsert({
      where: { reviewId_reporterId: { reviewId, reporterId } },
      create: { reviewId, reporterId, reason },
      update: reason ? { reason } : {},
    });

    const reportCount = await this.prisma.reviewReport.count({
      where: { reviewId },
    });
    if (
      reportCount >= AUTO_HIDE_REPORT_THRESHOLD &&
      review.status === ACTIVE_REVIEW
    ) {
      await this.prisma.$transaction(async (tx) => {
        await tx.productReview.update({
          where: { id: reviewId },
          data: { status: HIDDEN_REVIEW },
        });
        await this.recomputeRating(tx, review.productId);
      });
    }

    return {
      data: {
        id: reviewId,
        reported: true,
        alreadyReported: Boolean(already),
      },
    };
  }

  /**
   * Parameter signed upload foto ulasan ke Cloudinary (folder ratis/reviews);
   * frontend mengunggah berkas langsung, secret hanya di backend.
   */
  async signReviewUpload(customerId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: customerId },
      select: { id: true, googleSub: true, phoneVerifiedAt: true },
    });
    if (!user) throw new UnauthorizedException('Sesi tidak valid');
    assertPhoneVerified(user, 'menulis ulasan');
    const cloudinary = this.cloudinaryConfig();
    if (!cloudinary) {
      throw new ServiceUnavailableException(
        'Upload foto ulasan belum dikonfigurasi (Cloudinary)',
      );
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHash('sha1')
      .update(`folder=${REVIEW_FOLDER}&timestamp=${timestamp}${cloudinary.apiSecret}`)
      .digest('hex');
    return {
      cloudName: cloudinary.cloudName,
      apiKey: cloudinary.apiKey,
      timestamp,
      signature,
      folder: REVIEW_FOLDER,
    };
  }
}
