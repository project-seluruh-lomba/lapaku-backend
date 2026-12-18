import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  FinanceTransactionSource,
  FinanceTransactionType,
  NotificationType,
  OrderStatus,
  Prisma,
  ProductEtalaseStatus,
  ShopStatus,
  StockMovementType,
  UserRole,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  createHash,
  createHmac,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AdminLogService } from '../common/services/admin-log.service';
import { OtpSenderService } from '../auth/services/otp-sender.service';
import {
  getPagination,
  parseDateEndWib,
  parseDateStartWib,
  slugify,
  startOfDayWib,
} from '../common/utils/helpers';
import {
  notifyCustomer,
  notifyCustomerOrderStatus,
  notifyLowStock,
  notifyShopUsers,
} from '../common/utils/notifications';
import {
  financePaymentLabel,
  mapFinancePaymentMethod,
} from '../common/utils/finance-payment-method';
import { markOrderPaidAsLunas } from '../payments/mark-order-paid.util';
import { RegisterOwnerDto } from '../auth/dto/register.dto';
import { LoginDto } from '../auth/dto/login.dto';

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const SHOP_PHOTO_FOLDER = 'ratis/shops';
const PRODUCT_PHOTO_FOLDER = 'ratis/products';
/** Batas galeri produk: 1 foto utama + maksimal 4 foto tambahan. */
const MAX_PRODUCT_EXTRA_IMAGES = 4;

type AuthLikeUser = {
  id: string;
  role: UserRole;
  isActive: boolean;
  email: string;
  name: string;
};

@Injectable()
export class OwnerService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private adminLog: AdminLogService,
    private config: ConfigService,
    private otpSender: OtpSenderService,
  ) {}

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { ownedShop: true },
    });
    const invalid = new ForbiddenException('Email atau password salah');
    if (!user || !user.passwordHash) throw invalid;
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw invalid;
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');
    if (user.role !== UserRole.OWNER)
      throw new ForbiddenException('Akun ini bukan pemilik UMKM');
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      role: user.role,
    });
    return {
      accessToken,
      user: this.mapUser(user),
      shop: user.ownedShop ? this.mapShop(user.ownedShop) : null,
    };
  }

  /** Kirim (atau kirim ulang) OTP WhatsApp untuk verifikasi nomor HP pendaftaran owner. */
  async requestRegistrationOtp(rawPhone: string) {
    const phone = this.normalizePhoneOrThrow(rawPhone);

    const used = await this.prisma.user.findFirst({
      where: { phone },
      select: { id: true },
    });
    if (used) {
      throw new ConflictException(
        'Nomor HP ini sudah terdaftar. Silakan login.',
      );
    }

    const existing = await this.prisma.ownerRegistrationOtp.findUnique({
      where: { phone },
      select: { otpLastSentAt: true },
    });
    if (existing) {
      const waitMs =
        OTP_RESEND_COOLDOWN_MS - (Date.now() - existing.otpLastSentAt.getTime());
      if (waitMs > 0) {
        throw new HttpException(
          {
            message: `Tunggu ${Math.ceil(waitMs / 1000)} detik sebelum kirim ulang kode.`,
            code: 'OTP_RESEND_COOLDOWN',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const code = this.generateOtpCode();
    // Kirim dulu: pengiriman gagal tidak menulis tantangan baru.
    const sendResult = await this.otpSender.sendWhatsAppOtp(phone, code);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
    const fields = {
      otpHash: this.hashOtp(phone, code),
      otpExpiresAt: expiresAt,
      otpAttempts: 0,
      otpLastSentAt: now,
    };
    await this.prisma.ownerRegistrationOtp.upsert({
      where: { phone },
      create: { phone, ...fields },
      update: fields,
    });

    return {
      phone,
      phoneMasked: this.maskPhone(phone),
      expiresAt: expiresAt.toISOString(),
      expiresInSeconds: OTP_TTL_MS / 1000,
      resendAfterSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
      ...(sendResult.devOtp ? { devOtp: sendResult.devOtp } : {}),
    };
  }

  /** Validasi kode OTP pendaftaran owner; mengembalikan id tantangan untuk dihapus. */
  private async assertOwnerRegistrationOtp(phone: string, code: string) {
    const challenge = await this.prisma.ownerRegistrationOtp.findUnique({
      where: { phone },
    });
    if (!challenge) {
      throw new BadRequestException(
        'Minta kode OTP terlebih dahulu untuk nomor HP ini.',
      );
    }
    if (challenge.otpExpiresAt.getTime() <= Date.now()) {
      await this.prisma.ownerRegistrationOtp
        .delete({ where: { id: challenge.id } })
        .catch(() => undefined);
      throw new BadRequestException(
        'Kode OTP kedaluwarsa. Kirim kode baru untuk melanjutkan.',
      );
    }
    if (challenge.otpAttempts >= OTP_MAX_ATTEMPTS) {
      throw new HttpException(
        {
          message:
            'Percobaan OTP terlalu banyak. Kirim kode baru untuk melanjutkan.',
          code: 'OTP_ATTEMPTS_EXHAUSTED',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!this.otpMatches(phone, code, challenge.otpHash)) {
      const attempts = challenge.otpAttempts + 1;
      await this.prisma.ownerRegistrationOtp.update({
        where: { id: challenge.id },
        data: { otpAttempts: attempts },
      });
      const left = OTP_MAX_ATTEMPTS - attempts;
      throw new BadRequestException(
        left > 0
          ? `Kode OTP salah. Sisa percobaan: ${left}.`
          : 'Kode OTP salah dan percobaan habis. Kirim kode baru untuk melanjutkan.',
      );
    }
    return challenge.id;
  }

  private cloudinaryConfig() {
    const read = (key: string) =>
      (this.config?.get<string>(key) ?? process.env[key] ?? '').trim();
    const cloudName = read('CLOUDINARY_CLOUD_NAME');
    const apiKey = read('CLOUDINARY_API_KEY');
    const apiSecret = read('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) return null;
    return { cloudName, apiKey, apiSecret };
  }

  /**
   * Parameter signed upload foto usaha ke Cloudinary (folder ratis/shops)
   * untuk pendaftaran owner; frontend mengunggah berkas langsung lalu
   * mengirim secure_url sebagai `photoUrl` pada register.
   */
  /**
   * URL Cloudinary dari cloud lain ditolak; URL cloud sendiri (hasil
   * signed upload) dan nama berkas legacy dari multipart tetap diterima.
   */
  private assertValidShopPhotoUrl(photoUrl: string | null) {
    const cloudinary = this.cloudinaryConfig();
    if (
      cloudinary &&
      photoUrl?.startsWith('https://res.cloudinary.com/') &&
      !photoUrl.startsWith(
        `https://res.cloudinary.com/${cloudinary.cloudName}/image/upload/`,
      )
    ) {
      throw new BadRequestException('URL foto usaha tidak valid.');
    }
  }

  private signCloudinaryUpload(folder: string, label: string) {
    const cloudinary = this.cloudinaryConfig();
    if (!cloudinary) {
      throw new ServiceUnavailableException(
        `Upload ${label} belum dikonfigurasi (Cloudinary)`,
      );
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHash('sha1')
      .update(`folder=${folder}&timestamp=${timestamp}${cloudinary.apiSecret}`)
      .digest('hex');
    return {
      cloudName: cloudinary.cloudName,
      apiKey: cloudinary.apiKey,
      timestamp,
      signature,
      folder,
    };
  }

  signShopPhotoUpload() {
    return this.signCloudinaryUpload(SHOP_PHOTO_FOLDER, 'foto toko');
  }

  /** Parameter signed upload foto produk ke Cloudinary (folder ratis/products). */
  signProductPhotoUpload() {
    return this.signCloudinaryUpload(PRODUCT_PHOTO_FOLDER, 'foto produk');
  }

  /**
   * Bersihkan & validasi URL foto produk dari klien: trim, buang yang kosong,
   * tolak URL Cloudinary dari cloud lain, batasi galeri tambahan.
   * Mengembalikan URL yang aman disimpan; pemanggil gagal 400 bila tidak valid.
   */
  private sanitizeProductImages(imageUrl: unknown, images: unknown) {
    const cleanMain =
      typeof imageUrl === 'string' && imageUrl.trim() ? imageUrl.trim() : null;
    if (cleanMain) this.assertValidShopPhotoUrl(cleanMain);
    const cleanExtras = (Array.isArray(images) ? images : [])
      .filter((url): url is string => typeof url === 'string' && url.trim().length > 0)
      .map((url) => url.trim())
      .slice(0, MAX_PRODUCT_EXTRA_IMAGES);
    for (const url of cleanExtras) this.assertValidShopPhotoUrl(url);
    return { imageUrl: cleanMain, images: cleanExtras };
  }

  async register(dto: RegisterOwnerDto) {
    const email = dto.email.trim().toLowerCase();
    const phone = this.normalizePhoneOrThrow(dto.phone);
    const otpChallengeId = await this.assertOwnerRegistrationOtp(
      phone,
      dto.otpCode,
    );
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email sudah terdaftar');
    if (dto.confirmPassword !== dto.password)
      throw new BadRequestException('Konfirmasi password tidak cocok');
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const slug = await this.uniqueShopSlug(
      slugify(dto.shopName) || 'umkm-ratis',
    );
    const nib = this.normalizeNib(dto.nib, null);
    const tagline = dto.tagline?.trim() || null;
    const photoUrl = dto.photoUrl?.trim() || null;
    this.assertValidShopPhotoUrl(photoUrl);
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: dto.name.trim(),
            email,
            passwordHash,
            role: UserRole.OWNER,
            phone,
            phoneVerifiedAt: new Date(),
          },
        });
        const shop = await tx.shop.create({
          data: {
            ownerId: user.id,
            name: dto.shopName.trim(),
            slug,
            description: dto.description.trim(),
            phone,
            email,
            address: dto.address.trim(),
            nib,
            photoUrl,
            ...(tagline ? { profileData: { tagline } } : {}),
            status: ShopStatus.pending,
            statusHistories: {
              create: {
                fromStatus: null,
                toStatus: ShopStatus.pending,
                reason: 'Pendaftaran UMKM baru',
                changedById: null,
              },
            },
          },
        });
        await tx.ownerRegistrationOtp.delete({
          where: { id: otpChallengeId },
        });
        return { user, shop };
      });
      const accessToken = await this.jwt.signAsync({
        sub: created.user.id,
        role: created.user.role,
      });
      return {
        accessToken,
        user: this.mapUser(created.user),
        shop: this.mapShop(created.shop),
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email atau NIB sudah terdaftar');
      }
      throw error;
    }
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { ownedShop: true },
    });
    if (!user) throw new NotFoundException('Sesi tidak valid');
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');
    return {
      data: {
        user: this.mapUser(user),
        shop: user.ownedShop ? this.mapShop(user.ownedShop) : null,
      },
    };
  }

  async getShop(ownerId: string) {
    const shop = await this.getOwnedShop(ownerId);
    return { data: this.mapShopDetail(shop) };
  }

  /**
   * Ganti foto sampul toko. Berbeda dengan updateShop, perubahan ini
   * diizinkan juga saat toko masih pending agar sampul bisa dilengkapi
   * sebelum verifikasi selesai; toko nonaktif tetap tidak bisa diubah.
   */
  async updateShopPhoto(ownerId: string, rawPhotoUrl: string) {
    const shop = await this.getOwnedShop(ownerId);
    if (shop.status === ShopStatus.nonaktif)
      throw new ConflictException('Toko nonaktif tidak dapat diubah.');
    const photoUrl = rawPhotoUrl.trim();
    this.assertValidShopPhotoUrl(photoUrl);
    const updated = await this.prisma.shop.update({
      where: { id: shop.id },
      data: { photoUrl },
    });
    return { data: this.mapShopDetail(updated) };
  }

  async updateShop(ownerId: string, dto: any) {
    const shop = await this.getOwnedShop(ownerId);
    if (shop.status === ShopStatus.pending)
      throw new ConflictException(
        'Profil dapat diubah setelah peninjauan admin selesai.',
      );
    if (shop.status === ShopStatus.nonaktif)
      throw new ConflictException('Toko nonaktif tidak dapat diubah.');
    const profileData = (shop.profileData as Record<string, any> | null) ?? {};
    const nib = this.normalizeNib(dto.nib, shop.nib);
    const nextProfile = {
      ...profileData,
      ...dto.profileData,
      tagline: dto.tagline ?? profileData.tagline,
      category: dto.category ?? profileData.category,
      whatsapp: dto.whatsapp ?? profileData.whatsapp,
      addressNote: dto.addressNote ?? profileData.addressNote,
      coordinates: dto.coordinates ?? profileData.coordinates,
      pirtValue: dto.pirtValue ?? profileData.pirtValue,
      halalValue: dto.halalValue ?? profileData.halalValue,
      internalNote: dto.internalNote ?? profileData.internalNote,
      schedule: dto.schedule ?? profileData.schedule,
      photos: dto.photos ?? profileData.photos,
      bank: dto.bank ?? profileData.bank,
      nibRegistration: dto.nibRegistration ?? profileData.nibRegistration,
      deliveryServices: dto.deliveryServices ?? profileData.deliveryServices,
    };
    if (typeof nextProfile.logoUrl === 'string' && nextProfile.logoUrl)
      this.assertValidShopPhotoUrl(nextProfile.logoUrl);
    const updated = await this.prisma.shop.update({
      where: { id: shop.id },
      data: {
        name: dto.name?.trim() ?? shop.name,
        description: dto.description?.trim() ?? shop.description,
        phone: dto.phone?.trim() ?? shop.phone,
        email: dto.email?.trim() ?? shop.email,
        address: dto.address?.trim() ?? shop.address,
        addressNote: dto.addressNote?.trim() ?? shop.addressNote,
        photoUrl: dto.photoUrl?.trim() ?? shop.photoUrl,
        nib,
        operationalHours:
          dto.operationalHours ?? shop.operationalHours ?? undefined,
        profileData: nextProfile,
      },
    });
    return { data: this.mapShop(updated) };
  }

  async resubmit(ownerId: string, dto: any) {
    const shop = await this.getOwnedShop(ownerId);
    if (shop.status !== ShopStatus.ditolak)
      throw new ConflictException(
        'Hanya pendaftaran berstatus ditolak yang dapat diajukan ulang',
      );
    const updated = await this.prisma.$transaction(async (tx) => {
      const fresh = await tx.shop.findUnique({ where: { id: shop.id } });
      if (!fresh || fresh.status !== ShopStatus.ditolak)
        throw new ConflictException(
          'Status toko sudah berubah, muat ulang halaman',
        );
      return tx.shop.update({
        where: { id: fresh.id },
        data: {
          name: dto.shopName?.trim() ?? fresh.name,
          phone: dto.phone?.trim() ?? fresh.phone,
          address: dto.address?.trim() ?? fresh.address,
          description: dto.description?.trim() ?? fresh.description,
          photoUrl: dto.photoUrl?.trim() || fresh.photoUrl,
          nib: this.normalizeNib(dto.nib, fresh.nib),
          status: ShopStatus.pending,
          statusReason: null,
          statusHistories: {
            create: {
              fromStatus: ShopStatus.ditolak,
              toStatus: ShopStatus.pending,
              reason: 'Pengajuan ulang oleh pemilik',
              changedById: ownerId,
            },
          },
        },
      });
    });
    return { data: this.mapShop(updated) };
  }

  async categories(ownerId: string) {
    await this.getOwnedShop(ownerId);
    const categories = await this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, slug: true, isActive: true },
    });
    return { data: categories };
  }

  async dashboard(ownerId: string, range: '7d' | '30d' = '7d') {
    const shop = await this.getOwnedShop(ownerId);
    const days = range === '30d' ? 30 : 7;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (days - 1));
    const [
      orders,
      products,
      lowStock,
      revenueAgg,
      trendOrders,
      notifications,
      unreadCount,
    ] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          shopId: shop.id,
          status: { in: [OrderStatus.pending, OrderStatus.diproses] },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { items: true },
      }),
      this.prisma.product.findMany({
        where: { shopId: shop.id },
        orderBy: [{ sold: 'desc' }, { updatedAt: 'desc' }],
        take: 5,
      }),
      this.prisma.product.findMany({
        where: { shopId: shop.id, isActive: true, stock: { lte: 5 } },
        orderBy: [{ stock: 'asc' }, { updatedAt: 'desc' }],
        take: 8,
      }),
      this.prisma.order.aggregate({
        where: {
          shopId: shop.id,
          status: OrderStatus.selesai,
          createdAt: { gte: start },
        },
        _sum: { total: true },
        _count: { _all: true },
      }),
      this.prisma.order.findMany({
        where: {
          shopId: shop.id,
          status: OrderStatus.selesai,
          createdAt: { gte: start },
        },
        select: { createdAt: true, total: true },
      }),
      this.prisma.notification.findMany({
        where: { shopId: shop.id, userId: ownerId },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      this.prisma.notification.count({
        where: { shopId: shop.id, userId: ownerId, isRead: false },
      }),
    ]);
    const trend = Array.from({ length: days }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      const omzet = trendOrders
        .filter((o) => o.createdAt.toISOString().slice(0, 10) === key)
        .reduce((s, o) => s + o.total, 0);
      return {
        label: d
          .toLocaleDateString('id-ID', { weekday: 'short' })
          .replace('.', ''),
        omzet,
      };
    });
    return {
      data: {
        shop: this.mapShop(shop),
        summary: {
          omzet: revenueAgg._sum.total ?? 0,
          completedOrders: revenueAgg._count._all,
          activeOrders: orders.length,
          lowStockCount: lowStock.length,
        },
        trend,
        topProducts: products.map((p, i) => ({
          id: p.id,
          name: p.name,
          sold: p.sold,
          remaining: p.stock,
          unit: p.stockUnit,
          revenue: `Rp ${Math.round((p.price * p.sold) / 1000)} rb`,
          rank: i + 1,
          visual: this.visualFor(p.categoryId, i),
        })),
        ordersNeedingAction: orders.map((o) => this.mapOrder(o)),
        lowStockItems: lowStock.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.categoryId,
          remaining: p.stock,
          minimum: p.minStock,
          unit: p.stockUnit,
          level:
            p.stock <= 0 || p.stock <= Math.max(1, Math.floor(p.minStock / 2))
              ? 'kritis'
              : 'hampir',
        })),
        notifications: notifications.map((item) =>
          this.mapOwnerNotification(item),
        ),
        unreadCount,
      },
    };
  }

  async listProducts(ownerId: string, query: any) {
    const shop = await this.getOwnedShop(ownerId);
    const { page, limit, skip, take } = getPagination(query.page, query.limit);
    const where: Prisma.ProductWhereInput = { shopId: shop.id };
    if (query.q?.trim())
      where.OR = [
        { name: { contains: query.q.trim() } },
        { sku: { contains: query.q.trim() } },
      ];
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.category) where.category = { name: query.category };
    if (query.etalase === 'aktif' || query.etalase === 'nonaktif')
      where.etalaseStatus = query.etalase;
    if (query.stockStatus === 'habis') where.stock = { lte: 0 };
    const [total, items] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { category: true },
      }),
    ]);
    let data = items.map((p) => this.mapProduct(p));
    if (query.stockStatus === 'menipis')
      data = data.filter((p) => p.stock > 0 && p.stock <= p.minStock);
    if (query.stockStatus === 'aman')
      data = data.filter((p) => p.stock > p.minStock);
    return { data, meta: { page, limit, total } };
  }

  async getProduct(ownerId: string, id: string) {
    const shop = await this.getOwnedShop(ownerId);
    const p = await this.prisma.product.findFirst({
      where: { id, shopId: shop.id },
      include: {
        category: true,
        stockMovements: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: {
            actor: { select: { id: true, name: true, role: true } },
            order: { select: { code: true } },
          },
        },
      },
    });
    if (!p) throw new NotFoundException('Produk tidak ditemukan');
    return {
      data: {
        ...this.mapProduct(p),
        stockLog: p.stockMovements.map((m) => this.mapStockMovement(m)),
      },
    };
  }

  async createProduct(ownerId: string, dto: any) {
    const shop = await this.getOwnedShop(ownerId);
    this.assertShopWritable(shop);
    const category = await this.resolveCategory(dto.categoryId, dto.category);
    const sku = dto.sku?.trim() || (await this.generateSku(dto.name));
    const { imageUrl: cleanImageUrl, images: productImages } =
      this.sanitizeProductImages(dto.imageUrl, dto.images);
    const discountPercent = dto.discountPercent
      ? Math.min(99, Math.max(0, Number(dto.discountPercent)))
      : null;
    const parsedFlashEnd = dto.flashSaleEndsAt ? new Date(dto.flashSaleEndsAt) : null;
    const flashSaleEndsAt =
      discountPercent && parsedFlashEnd && !Number.isNaN(parsedFlashEnd.getTime())
        ? parsedFlashEnd
        : null;
    const product = await this.prisma.product.create({
      data: {
        shopId: shop.id,
        categoryId: category.id,
        name: dto.name.trim(),
        sku,
        description: dto.description?.trim() || null,
        imageUrl: cleanImageUrl,
        ...(productImages.length ? { images: productImages } : {}),
        price: Number(dto.price),
        discountPercent,
        flashSaleEndsAt,
        detail: dto.detail?.trim() || 'per pcs',
        stock: Math.max(0, Number(dto.stock ?? 0)),
        stockUnit: dto.stockUnit?.trim() || 'pcs',
        minStock: Math.max(0, Number(dto.minStock ?? 5)),
        etalaseStatus:
          dto.etalase === 'nonaktif' || dto.active === false
            ? ProductEtalaseStatus.nonaktif
            : ProductEtalaseStatus.aktif,
        isActive: dto.active !== false,
        favorite: !!dto.favorite,
        seasonal: !!dto.seasonal,
      },
      include: { category: true },
    });
    if (product.stock > 0) {
      await this.prisma.stockMovement.create({
        data: {
          shopId: shop.id,
          productId: product.id,
          type: StockMovementType.IN,
          delta: product.stock,
          stockBefore: 0,
          stockAfter: product.stock,
          reason: 'Stok awal',
          actorId: ownerId,
        },
      });
    }
    return { data: this.mapProduct(product) };
  }

  async updateProduct(ownerId: string, id: string, dto: any) {
    const shop = await this.getOwnedShop(ownerId);
    this.assertShopWritable(shop);
    const existing = await this.prisma.product.findFirst({
      where: { id, shopId: shop.id },
    });
    if (!existing) throw new NotFoundException('Produk tidak ditemukan');
    const category =
      dto.categoryId || dto.category
        ? await this.resolveCategory(dto.categoryId, dto.category)
        : null;
    const nextDiscountPercent =
      dto.discountPercent !== undefined
        ? dto.discountPercent
          ? Math.min(99, Math.max(0, Number(dto.discountPercent)))
          : null
        : existing.discountPercent;
    const parsedFlashEnd = dto.flashSaleEndsAt ? new Date(dto.flashSaleEndsAt) : null;
    const nextFlashSaleEndsAt = !nextDiscountPercent
      ? null
      : dto.flashSaleEndsAt !== undefined
        ? parsedFlashEnd && !Number.isNaN(parsedFlashEnd.getTime())
          ? parsedFlashEnd
          : null
        : existing.flashSaleEndsAt;
    // Foto hanya diubah bila klien mengirimkannya; bila dikirim, wajib bersih
    // & valid (sebelumnya update melewatkan validasi URL foto sama sekali).
    const hasImageUpdate =
      dto.imageUrl !== undefined || Array.isArray(dto.images);
    const cleanedImages = hasImageUpdate
      ? this.sanitizeProductImages(
          dto.imageUrl !== undefined ? dto.imageUrl : existing.imageUrl,
          dto.images !== undefined ? dto.images : existing.images,
        )
      : null;
    const product = await this.prisma.product.update({
      where: { id },
      data: {
        name: dto.name?.trim() ?? existing.name,
        categoryId: category?.id ?? existing.categoryId,
        sku: dto.sku?.trim() ?? existing.sku,
        description:
          dto.description !== undefined
            ? dto.description?.trim() || null
            : existing.description,
        ...(cleanedImages
          ? { imageUrl: cleanedImages.imageUrl, images: cleanedImages.images }
          : {}),
        price: dto.price !== undefined ? Number(dto.price) : existing.price,
        discountPercent: nextDiscountPercent,
        flashSaleEndsAt: nextFlashSaleEndsAt,
        detail: dto.detail?.trim() ?? existing.detail,
        stockUnit: dto.stockUnit?.trim() ?? existing.stockUnit,
        minStock:
          dto.minStock !== undefined
            ? Math.max(0, Number(dto.minStock))
            : existing.minStock,
        etalaseStatus: dto.etalase
          ? dto.etalase === 'nonaktif'
            ? ProductEtalaseStatus.nonaktif
            : ProductEtalaseStatus.aktif
          : existing.etalaseStatus,
        isActive: dto.active !== undefined ? !!dto.active : existing.isActive,
        favorite:
          dto.favorite !== undefined ? !!dto.favorite : existing.favorite,
        seasonal:
          dto.seasonal !== undefined ? !!dto.seasonal : existing.seasonal,
      },
      include: { category: true },
    });
    return { data: this.mapProduct(product) };
  }

  async adjustProductStock(ownerId: string, id: string, dto: any) {
    const shop = await this.getOwnedShop(ownerId);
    this.assertShopWritable(shop);
    const amount = Math.max(1, Number(dto.amount ?? 0));
    const mode = dto.mode === 'kurangi' ? 'kurangi' : 'tambah';
    const delta = mode === 'kurangi' ? -amount : amount;
    const result = await this.prisma.$transaction(async (tx) => {
      const p = await tx.product.findFirst({
        where: { id, shopId: shop.id },
        include: { category: true },
      });
      if (!p) throw new NotFoundException('Produk tidak ditemukan');
      const nextStock = p.stock + delta;
      if (nextStock < 0)
        throw new BadRequestException('Stok tidak boleh negatif.');
      const updated = await tx.product.update({
        where: { id: p.id },
        data: { stock: nextStock },
        include: { category: true },
      });
      await tx.stockMovement.create({
        data: {
          shopId: shop.id,
          productId: p.id,
          type:
            mode === 'kurangi' ? StockMovementType.OUT : StockMovementType.IN,
          delta,
          stockBefore: p.stock,
          stockAfter: nextStock,
          reason:
            dto.reason?.trim() ||
            (mode === 'kurangi' ? 'Koreksi stok' : 'Restock'),
          note: dto.note?.trim() || null,
          actorId: ownerId,
        },
      });
      await notifyLowStock(tx, {
        shopId: shop.id,
        productId: p.id,
        productName: p.name,
        stockBefore: p.stock,
        stockAfter: nextStock,
        minStock: p.minStock,
        unit: p.stockUnit,
      });
      return updated;
    });
    return { data: this.mapProduct(result) };
  }

  async deleteProduct(ownerId: string, id: string) {
    const shop = await this.getOwnedShop(ownerId);
    this.assertShopWritable(shop);
    await this.prisma.$transaction(async (tx) => {
      const p = await tx.product.findFirst({
        where: { id, shopId: shop.id },
        include: { _count: { select: { orderItems: true } } },
      });
      if (!p) throw new NotFoundException('Produk tidak ditemukan');
      if (p._count.orderItems > 0)
        throw new ConflictException(
          'Produk yang pernah dipesan tidak dapat dihapus. Nonaktifkan produk sebagai gantinya.',
        );
      await tx.stockMovement.deleteMany({
        where: { productId: p.id, shopId: shop.id },
      });
      await tx.product.delete({ where: { id: p.id } });
    });
    return { data: { id } };
  }

  async listOrders(ownerId: string, query: any) {
    const shop = await this.getOwnedShop(ownerId);
    const { page, limit, skip, take } = getPagination(query.page, query.limit);
    const where: Prisma.OrderWhereInput = { shopId: shop.id };
    if (query.status && query.status !== 'semua') where.status = query.status;
    if (query.fulfillment && query.fulfillment !== 'semua')
      where.fulfillment = query.fulfillment;
    if (query.q?.trim()) {
      const q = query.q.trim();
      where.OR = [
        { code: { contains: q } },
        { customerName: { contains: q } },
        { customerPhone: { contains: q } },
      ];
    }
    const from = parseDateStartWib(query.from);
    const to = parseDateEndWib(query.to);
    if (from || to)
      where.createdAt = {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      };
    const [total, items, all] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: query.sort === 'terlama' ? 'asc' : 'desc' },
        include: { items: true },
      }),
      this.prisma.order.findMany({
        where: { shopId: shop.id },
        select: { status: true, total: true, createdAt: true },
      }),
    ]);
    const counts = {
      semua: all.length,
      pending: 0,
      diproses: 0,
      siap: 0,
      selesai: 0,
      dibatalkan: 0,
    };
    for (const o of all)
      (counts as any)[o.status] = ((counts as any)[o.status] ?? 0) + 1;
    return {
      data: items.map((o) => this.mapOrder(o)),
      meta: { page, limit, total },
      summary: { counts },
    };
  }

  async getOrder(ownerId: string, id: string) {
    const shop = await this.getOwnedShop(ownerId);
    const o = await this.prisma.order.findFirst({
      where: { id, shopId: shop.id },
      include: {
        items: true,
        statusHistories: {
          orderBy: { createdAt: 'asc' },
          include: { changedBy: { select: { id: true, name: true } } },
        },
      },
    });
    if (!o) throw new NotFoundException('Pesanan tidak ditemukan');
    return { data: this.mapOrder(o, true) };
  }

  async createManualOrder(ownerId: string, dto: any) {
    const shop = await this.getOwnedShop(ownerId);
    this.assertShopWritable(shop);
    const items = Array.isArray(dto.items) ? dto.items : [];
    if (items.length === 0)
      throw new BadRequestException('Pesanan minimal berisi satu produk.');
    const productIds = [...new Set(items.map((i: any) => String(i.productId)))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds as string[] }, shopId: shop.id },
    });
    if (products.length !== productIds.length)
      throw new BadRequestException('Ada produk yang tidak valid.');
    const order = await this.prisma.$transaction(async (tx) => {
      let total = 0;
      const mapped = items.map((i: any) => {
        const p = products.find((x) => x.id === i.productId)!;
        const qty = Math.max(1, Number(i.qty ?? i.quantity ?? 1));
        if (p.stock < qty)
          throw new ConflictException(`Stok ${p.name} tidak mencukupi`);
        total += p.price * qty;
        return {
          productId: p.id,
          productName: p.name,
          quantity: qty,
          unitPrice: p.price,
          note: i.note?.trim() || null,
        };
      });
      const code = await this.nextOrderCode(tx);
      const rawPaymentStatus = String(dto.paymentStatus || 'belum');
      const paymentStatus =
        rawPaymentStatus === 'lunas'
          ? 'dibayar'
          : rawPaymentStatus === 'batal'
            ? 'gagal'
            : rawPaymentStatus;
      const created = await tx.order.create({
        data: {
          code,
          shopId: shop.id,
          customerId: null,
          customerName: dto.customerName?.trim() || 'Pelanggan',
          customerPhone: dto.customerPhone?.trim() || null,
          fulfillment: dto.fulfillment || 'ambil',
          address: dto.address?.trim() || null,
          note: dto.note?.trim() || null,
          paymentMethod: dto.paymentMethod || 'Tunai di Kasir',
          paymentStatus,
          total,
          status: OrderStatus.pending,
          source: dto.source || 'manual',
          items: { create: mapped },
          statusHistories: {
            create: {
              fromStatus: null,
              toStatus: OrderStatus.pending,
              note: 'Pesanan manual dicatat pemilik',
              changedById: ownerId,
            },
          },
        },
        include: { items: true, statusHistories: true },
      });
      for (const item of mapped) {
        await tx.product.update({
          where: { id: item.productId! },
          data: { stock: { decrement: item.quantity } },
        });
        const p = products.find((x) => x.id === item.productId)!;
        await tx.stockMovement.create({
          data: {
            shopId: shop.id,
            productId: item.productId!,
            orderId: created.id,
            type: StockMovementType.OUT,
            delta: -item.quantity,
            stockBefore: p.stock,
            stockAfter: p.stock - item.quantity,
            reason: `Pesanan ${code}`,
            actorId: ownerId,
          },
        });
        await notifyLowStock(tx, {
          shopId: shop.id,
          productId: p.id,
          productName: p.name,
          stockBefore: p.stock,
          stockAfter: p.stock - item.quantity,
          minStock: p.minStock,
          unit: p.stockUnit,
        });
      }
      await tx.payment.create({
        data: {
          orderId: created.id,
          orderCode: code,
          gateway: 'manual',
          method: dto.paymentMethod || 'Tunai di Kasir',
          amount: total,
          status: paymentStatus,
          paidAt: paymentStatus === 'dibayar' ? new Date() : null,
        },
      });
      return created;
    });
    return { data: this.mapOrder(order, true) };
  }

  async updateOrderStatus(ownerId: string, id: string, dto: any) {
    const shop = await this.getOwnedShop(ownerId);
    const next = dto.status as OrderStatus;
    const allowed: Record<string, OrderStatus[]> = {
      [OrderStatus.pending]: [OrderStatus.diproses, OrderStatus.dibatalkan],
      [OrderStatus.diproses]: [OrderStatus.selesai, OrderStatus.dibatalkan],
      [OrderStatus.selesai]: [],
      [OrderStatus.dibatalkan]: [],
    };
    const reason = dto.reason?.trim();
    if (
      next === OrderStatus.dibatalkan &&
      (!reason || reason.length < 10 || reason.length > 300)
    ) {
      throw new BadRequestException(
        'Alasan pembatalan wajib 10 sampai 300 karakter.',
      );
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id, shopId: shop.id },
        include: { items: true },
      });
      if (!order) throw new NotFoundException('Pesanan tidak ditemukan');
      if (!allowed[order.status].includes(next))
        throw new ConflictException(
          `Transisi status ${order.status} -> ${next} tidak valid`,
        );
      if (next === OrderStatus.dibatalkan) {
        for (const item of order.items) {
          if (!item.productId) continue;
          const p = await tx.product.findUnique({
            where: { id: item.productId },
          });
          if (!p) continue;
          await tx.product.update({
            where: { id: p.id },
            data: { stock: { increment: item.quantity } },
          });
          await tx.stockMovement.create({
            data: {
              shopId: shop.id,
              productId: p.id,
              orderId: order.id,
              type: StockMovementType.IN,
              delta: item.quantity,
              stockBefore: p.stock,
              stockAfter: p.stock + item.quantity,
              reason: `Pembatalan ${order.code}`,
              note: dto.reason?.trim() || null,
              actorId: ownerId,
            },
          });
        }
      }
      if (next === OrderStatus.selesai) {
        await this.ensureFinanceIncome(tx, shop.id, ownerId, order.id);
        for (const item of order.items) {
          if (item.productId)
            await tx.product
              .update({
                where: { id: item.productId },
                data: { sold: { increment: item.quantity } },
              })
              .catch(() => undefined);
        }
      }
      const now = new Date();
      return tx.order.update({
        where: { id: order.id },
        data: {
          status: next,
          cancelReason:
            next === OrderStatus.dibatalkan ? reason : order.cancelReason,
          paymentStatus:
            next === OrderStatus.dibatalkan
              ? order.paymentStatus === 'dibayar' || order.paymentStatus === 'lunas'
                ? 'refund'
                : 'gagal'
              : next === OrderStatus.selesai
                ? 'dibayar'
                : order.paymentStatus,
          completedAt: next === OrderStatus.selesai ? now : order.completedAt,
          cancelledAt:
            next === OrderStatus.dibatalkan ? now : order.cancelledAt,
          statusHistories: {
            create: {
              fromStatus: order.status,
              toStatus: next,
              note: dto.reason?.trim() || dto.note?.trim() || null,
              changedById: ownerId,
            },
          },
        },
        include: {
          items: true,
          statusHistories: {
            orderBy: { createdAt: 'asc' },
            include: { changedBy: { select: { id: true, name: true } } },
          },
        },
      });
    });
    if (next === OrderStatus.dibatalkan) {
      await notifyShopUsers(this.prisma, {
        shopId: shop.id,
        type: NotificationType.order_cancelled,
        title: 'Pesanan dibatalkan',
        message: `${updated.code} dibatalkan. Alasan: ${reason}`,
        data: { orderId: updated.id, orderCode: updated.code, source: 'auto' },
      });
    }
    if (updated.customerId && next !== OrderStatus.pending) {
      await notifyCustomerOrderStatus(this.prisma, {
        customerId: updated.customerId,
        shopId: shop.id,
        orderId: updated.id,
        orderCode: updated.code,
        status: next,
        reason,
      });
    }
    return { data: this.mapOrder(updated, true) };
  }

  /** Tandai pembayaran lunas tanpa mengubah status pesanan (pembayaran manual terverifikasi toko). */
  async markOrderPaid(ownerId: string, orderId: string) {
    const shop = await this.getOwnedShop(ownerId);
    const updated = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, shopId: shop.id },
      });
      if (!order) throw new NotFoundException('Pesanan tidak ditemukan');
      await markOrderPaidAsLunas(tx, order, ownerId);
      return tx.order.findFirst({
        where: { id: order.id },
        include: {
          items: true,
          statusHistories: {
            orderBy: { createdAt: 'asc' },
            include: { changedBy: { select: { id: true, name: true } } },
          },
        },
      });
    });
    if (!updated) throw new NotFoundException('Pesanan tidak ditemukan');
    if (updated.customerId) {
      await notifyCustomer(this.prisma, {
        customerId: updated.customerId,
        shopId: shop.id,
        type: NotificationType.order_processed,
        title: 'Pembayaran diterima',
        message: `Pembayaran untuk pesanan ${updated.code} sudah diterima oleh toko.`,
        data: { orderId: updated.id, orderCode: updated.code, source: 'auto' },
      });
    }
    return { data: this.mapOrder(updated, true) };
  }

  async listFinance(ownerId: string, query: any) {
    const shop = await this.getOwnedShop(ownerId);
    const where: Prisma.FinanceTransactionWhereInput = { shopId: shop.id };
    if (query.type === 'expense' || query.type === 'income')
      where.type = query.type;
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.paymentMethod) where.paymentMethod = query.paymentMethod;
    if (query.q?.trim()) {
      const q = query.q.trim();
      where.OR = [
        { title: { contains: q } },
        { reference: { contains: q } },
        { vendor: { contains: q } },
        { detail: { contains: q } },
      ];
    }
    const from = parseDateStartWib(query.from);
    const to = parseDateEndWib(query.to);
    if (from || to)
      where.date = {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      };
    const { page, limit, skip, take } = getPagination(query.page, query.limit);
    const [total, items, all] = await Promise.all([
      this.prisma.financeTransaction.count({ where }),
      this.prisma.financeTransaction.findMany({
        where,
        skip,
        take,
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      }),
      this.prisma.financeTransaction.findMany({
        where: {
          shopId: shop.id,
          ...(from || to
            ? {
                date: {
                  ...(from ? { gte: from } : {}),
                  ...(to ? { lte: to } : {}),
                },
              }
            : {}),
        },
        select: { type: true, amount: true, categoryId: true, source: true },
      }),
    ]);
    const income = all
      .filter((x) => x.type === 'income')
      .reduce((s, x) => s + x.amount, 0);
    const expense = all
      .filter((x) => x.type === 'expense')
      .reduce((s, x) => s + x.amount, 0);
    const allocation: Record<string, number> = {
      'bahan-baku': 0,
      kemasan: 0,
      operasional: 0,
      lainnya: 0,
    };
    for (const x of all.filter((x) => x.type === 'expense')) {
      const group = ['bahan-baku', 'kemasan', 'operasional'].includes(
        x.categoryId || '',
      )
        ? (x.categoryId as string)
        : 'lainnya';
      allocation[group] += x.amount;
    }
    return {
      data: items.map((x) => this.mapFinance(x)),
      meta: { page, limit, total },
      summary: {
        income,
        expense,
        profit: income - expense,
        manualCount: all.filter((x) => x.source === 'manual').length,
        allocation,
      },
    };
  }

  async getFinanceSummary(ownerId: string, query: any) {
    const shop = await this.getOwnedShop(ownerId);
    const from = parseDateStartWib(query.from);
    const to = parseDateEndWib(query.to);
    const all = await this.prisma.financeTransaction.findMany({
      where: {
        shopId: shop.id,
        ...(from || to
          ? {
              date: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
      },
      select: { type: true, amount: true, categoryId: true, source: true },
    });
    const income = all
      .filter((x) => x.type === 'income')
      .reduce((s, x) => s + x.amount, 0);
    const expense = all
      .filter((x) => x.type === 'expense')
      .reduce((s, x) => s + x.amount, 0);
    return {
      data: {
        income,
        expense,
        profit: income - expense,
        manualCount: all.filter((x) => x.source === 'manual').length,
      },
    };
  }

  async createFinance(ownerId: string, dto: any) {
    const shop = await this.getOwnedShop(ownerId);
    this.assertShopWritable(shop);
    this.assertNotFutureDate(dto.date);
    const tx = await this.prisma.financeTransaction.create({
      data: {
        shopId: shop.id,
        type: FinanceTransactionType.expense,
        source: FinanceTransactionSource.manual,
        reference: dto.reference?.trim() || `EXP-${Date.now()}`,
        title: dto.title?.trim() || dto.description?.trim() || 'Pengeluaran',
        detail: dto.detail?.trim() || null,
        vendor: dto.vendor?.trim() || null,
        invoiceNumber: dto.invoiceNumber?.trim() || null,
        amount: Number(dto.amount),
        categoryId: dto.categoryId || null,
        paymentMethod: dto.paymentMethod || null,
        paymentLabel: dto.paymentLabel?.trim() || dto.paymentMethod || null,
        date: dto.date ? new Date(dto.date) : new Date(),
        timeLabel: dto.timeLabel || null,
        attachmentUrl: dto.attachmentUrl || null,
        createdById: ownerId,
      },
    });
    return { data: this.mapFinance(tx) };
  }

  async updateFinance(ownerId: string, id: string, dto: any) {
    const shop = await this.getOwnedShop(ownerId);
    this.assertShopWritable(shop);
    const existing = await this.prisma.financeTransaction.findFirst({
      where: { id, shopId: shop.id },
    });
    if (!existing) throw new NotFoundException('Transaksi tidak ditemukan');
    if (existing.source === FinanceTransactionSource.otomatis)
      throw new ConflictException('Transaksi otomatis tidak dapat diubah.');
    if (dto.date !== undefined) this.assertNotFutureDate(dto.date);
    const tx = await this.prisma.financeTransaction.update({
      where: { id },
      data: {
        title: dto.title?.trim() ?? existing.title,
        detail:
          dto.detail !== undefined
            ? dto.detail?.trim() || null
            : existing.detail,
        vendor:
          dto.vendor !== undefined
            ? dto.vendor?.trim() || null
            : existing.vendor,
        invoiceNumber:
          dto.invoiceNumber !== undefined
            ? dto.invoiceNumber?.trim() || null
            : existing.invoiceNumber,
        amount: dto.amount !== undefined ? Number(dto.amount) : existing.amount,
        categoryId:
          dto.categoryId !== undefined
            ? dto.categoryId || null
            : existing.categoryId,
        paymentMethod:
          dto.paymentMethod !== undefined
            ? dto.paymentMethod || null
            : existing.paymentMethod,
        paymentLabel:
          dto.paymentLabel !== undefined
            ? dto.paymentLabel?.trim() || null
            : existing.paymentLabel,
        date: dto.date ? new Date(dto.date) : existing.date,
        timeLabel: dto.timeLabel ?? existing.timeLabel,
        attachmentUrl:
          dto.attachmentUrl !== undefined
            ? dto.attachmentUrl || null
            : existing.attachmentUrl,
      },
    });
    return { data: this.mapFinance(tx) };
  }

  async deleteFinance(ownerId: string, id: string) {
    const shop = await this.getOwnedShop(ownerId);
    this.assertShopWritable(shop);
    const existing = await this.prisma.financeTransaction.findFirst({
      where: { id, shopId: shop.id },
    });
    if (!existing) throw new NotFoundException('Transaksi tidak ditemukan');
    if (existing.source === FinanceTransactionSource.otomatis)
      throw new ConflictException('Transaksi otomatis tidak dapat dihapus.');
    await this.prisma.financeTransaction.delete({ where: { id } });
    return { data: { id } };
  }
  async listStaff(ownerId: string) {
    const shop = await this.getOwnedShop(ownerId);
    const staff = await this.prisma.user.findMany({
      where: { staffShopId: shop.id, role: UserRole.STAFF },
      orderBy: { createdAt: 'desc' },
    });
    return {
      data: staff.map((s) => this.mapStaff(s)),
      summary: {
        total: staff.length,
        active: staff.filter((s) => s.isActive).length,
        quota: 5,
      },
    };
  }

  async getStaff(ownerId: string, id: string) {
    const shop = await this.getOwnedShop(ownerId);
    const staff = await this.prisma.user.findFirst({
      where: { id, staffShopId: shop.id, role: UserRole.STAFF },
    });
    if (!staff) throw new NotFoundException('Staf tidak ditemukan');
    return { data: this.mapStaffDetail(staff, shop.name) };
  }

  async createStaff(ownerId: string, dto: any) {
    const shop = await this.getOwnedShop(ownerId);
    if (shop.status !== ShopStatus.aktif)
      throw new ConflictException(
        'Staf hanya dapat ditambahkan saat toko aktif.',
      );
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const staff = await this.prisma.$transaction(async (tx) => {
      const count = await tx.user.count({
        where: { staffShopId: shop.id, role: UserRole.STAFF, isActive: true },
      });
      if (count >= 5)
        throw new ConflictException('Kuota staf aktif sudah penuh.');
      const exists = await tx.user.findUnique({ where: { email } });
      if (exists) throw new ConflictException('Email sudah terdaftar.');
      return tx.user.create({
        data: {
          name: dto.name.trim(),
          email,
          passwordHash,
          role: UserRole.STAFF,
          isActive: true,
          staffShopId: shop.id,
          phone: dto.phone?.trim() || null,
          staffRole: dto.role || 'Kasir & Layanan Pesanan',
          staffShiftId: dto.shiftId || 'pagi',
          staffWorkDays: dto.workDays ?? [
            'Senin',
            'Selasa',
            'Rabu',
            'Kamis',
            'Jumat',
            'Sabtu',
          ],
          staffBranch: dto.branch?.trim() || shop.name,
          staffInternalNote: dto.internalNote?.trim() || null,
          avatarColor: ['green', 'blue', 'gray'][Math.floor(Math.random() * 3)],
        },
      });
    });
    return { data: this.mapStaff(staff) };
  }

  async updateStaff(ownerId: string, id: string, dto: any) {
    const shop = await this.getOwnedShop(ownerId);
    this.assertShopWritable(shop);
    const existing = await this.prisma.user.findFirst({
      where: { id, staffShopId: shop.id, role: UserRole.STAFF },
    });
    if (!existing) throw new NotFoundException('Staf tidak ditemukan');
    const willActivate = dto.status
      ? dto.status === 'Aktif'
      : existing.isActive;
    if (willActivate && !existing.isActive)
      await this.assertStaffQuota(shop.id);
    const passwordHash = dto.password
      ? await bcrypt.hash(dto.password, 10)
      : undefined;
    const staff = await this.prisma.user.update({
      where: { id },
      data: {
        ...(passwordHash ? { passwordHash } : {}),
        name: dto.name?.trim() ?? existing.name,
        phone:
          dto.phone !== undefined ? dto.phone?.trim() || null : existing.phone,
        staffRole: dto.role ?? existing.staffRole,
        staffShiftId: dto.shiftId ?? existing.staffShiftId,
        staffWorkDays: dto.workDays ?? existing.staffWorkDays ?? undefined,
        staffBranch:
          dto.branch !== undefined
            ? dto.branch?.trim() || null
            : existing.staffBranch,
        staffInternalNote:
          dto.internalNote !== undefined
            ? dto.internalNote?.trim() || null
            : existing.staffInternalNote,
        isActive: dto.status ? dto.status === 'Aktif' : existing.isActive,
      },
    });
    return { data: this.mapStaff(staff) };
  }

  async updateStaffStatus(ownerId: string, id: string, dto: any) {
    const shop = await this.getOwnedShop(ownerId);
    this.assertShopWritable(shop);
    const existing = await this.prisma.user.findFirst({
      where: { id, staffShopId: shop.id, role: UserRole.STAFF },
    });
    if (!existing) throw new NotFoundException('Staf tidak ditemukan');
    const isActive = dto.status === 'Aktif' || dto.isActive === true;
    if (isActive && !existing.isActive) await this.assertStaffQuota(shop.id);
    const staff = await this.prisma.user.update({
      where: { id },
      data: { isActive },
    });
    return { data: this.mapStaff(staff) };
  }

  async resetStaffPassword(ownerId: string, id: string) {
    const shop = await this.getOwnedShop(ownerId);
    this.assertShopWritable(shop);
    const existing = await this.prisma.user.findFirst({
      where: { id, staffShopId: shop.id, role: UserRole.STAFF },
    });
    if (!existing) throw new NotFoundException('Staf tidak ditemukan');
    const password = `Ratis${Math.floor(100000 + Math.random() * 900000)}`;
    await this.prisma.user.update({
      where: { id },
      data: { passwordHash: await bcrypt.hash(password, 10) },
    });
    return { data: { id, temporaryPassword: password } };
  }

  async listNotifications(ownerId: string, query: any) {
    const shop = await this.getOwnedShop(ownerId);
    const { page, limit, skip, take } = getPagination(query.page, query.limit);
    const where: Prisma.NotificationWhereInput = {
      shopId: shop.id,
      userId: ownerId,
      ...(query.unreadOnly === 'true' ? { isRead: false } : {}),
    };
    const [total, items, unread] = await Promise.all([
      this.prisma.notification.count({ where }),
      this.prisma.notification.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count({
        where: { shopId: shop.id, userId: ownerId, isRead: false },
      }),
    ]);
    return {
      data: items.map((item) => this.mapOwnerNotification(item)),
      meta: { page, limit, total },
      summary: { unread },
    };
  }

  async markNotificationRead(ownerId: string, id: string) {
    const shop = await this.getOwnedShop(ownerId);
    const item = await this.prisma.notification.findFirst({
      where: { id, shopId: shop.id, userId: ownerId },
    });
    if (!item) throw new NotFoundException('Notifikasi tidak ditemukan');
    const updated = await this.prisma.notification.update({
      where: { id: item.id },
      data: { isRead: true },
    });
    return { data: this.mapOwnerNotification(updated) };
  }

  async markAllNotificationsRead(ownerId: string) {
    const shop = await this.getOwnedShop(ownerId);
    const updated = await this.prisma.notification.updateMany({
      where: { shopId: shop.id, userId: ownerId, isRead: false },
      data: { isRead: true },
    });
    return { data: { updated: updated.count } };
  }

  async reports(ownerId: string, query: any) {
    const shop = await this.getOwnedShop(ownerId);
    const from =
      parseDateStartWib(query.from) ?? new Date(Date.now() - 29 * 86400000);
    const to = parseDateEndWib(query.to) ?? new Date();
    const orders = await this.prisma.order.findMany({
      where: { shopId: shop.id, createdAt: { gte: from, lte: to } },
      include: { items: true },
      orderBy: { createdAt: 'asc' },
    });
    const daysMap = new Map<string, any>();
    for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
      const key = d.toISOString().slice(0, 10);
      daysMap.set(key, {
        date: key,
        orders: 0,
        completed: 0,
        pending: 0,
        processing: 0,
        cancelled: 0,
        omzet: 0,
        onlineOrders: 0,
        posOrders: 0,
        onlineOmzet: 0,
        posOmzet: 0,
      });
    }
    for (const o of orders) {
      const key = o.createdAt.toISOString().slice(0, 10);
      const row = daysMap.get(key);
      if (!row) continue;
      row.orders += 1;
      if (o.status === OrderStatus.selesai) {
        row.completed += 1;
        row.omzet += o.total;
      }
      if (o.status === OrderStatus.pending) row.pending += 1;
      if (o.status === OrderStatus.diproses) row.processing += 1;
      if (o.status === OrderStatus.dibatalkan) row.cancelled += 1;
      const isPos = o.source === 'pos' || o.source === 'manual';
      if (isPos) {
        row.posOrders += 1;
        if (o.status === OrderStatus.selesai) row.posOmzet += o.total;
      } else {
        row.onlineOrders += 1;
        if (o.status === OrderStatus.selesai) row.onlineOmzet += o.total;
      }
    }
    const days = [...daysMap.values()];
    const totals = days.reduce(
      (a, d) => ({
        orders: a.orders + d.orders,
        completed: a.completed + d.completed,
        pending: a.pending + d.pending,
        processing: a.processing + d.processing,
        cancelled: a.cancelled + d.cancelled,
        omzet: a.omzet + d.omzet,
        onlineOrders: a.onlineOrders + d.onlineOrders,
        posOrders: a.posOrders + d.posOrders,
        onlineOmzet: a.onlineOmzet + d.onlineOmzet,
        posOmzet: a.posOmzet + d.posOmzet,
      }),
      {
        orders: 0,
        completed: 0,
        pending: 0,
        processing: 0,
        cancelled: 0,
        omzet: 0,
        onlineOrders: 0,
        posOrders: 0,
        onlineOmzet: 0,
        posOmzet: 0,
      },
    );
    const products = await this.prisma.product.findMany({
      where: { shopId: shop.id },
      orderBy: { sold: 'desc' },
      take: 5,
      include: { category: true },
    });
    return {
      data: {
        days,
        summary: {
          ...totals,
          totalOrders: totals.orders,
          completedOrders: totals.completed,
          pendingOrders: totals.pending,
          processingOrders: totals.processing,
          cancelledOrders: totals.cancelled,
          averageOrderValue: totals.completed
            ? Math.round(totals.omzet / totals.completed)
            : 0,
          successRate: totals.orders
            ? (totals.completed / totals.orders) * 100
            : 0,
          peakDay: days.reduce(
            (p: any, d: any) => (!p || d.omzet > p.omzet ? d : p),
            null,
          ),
          averageDailyOmzet: days.length
            ? Math.round(totals.omzet / days.length)
            : 0,
          products: products.map((p, i) => ({
            id: p.id,
            name: p.name,
            category: p.category?.name || '-',
            unit: p.stockUnit,
            sold: p.sold,
            revenue: p.sold * p.price,
            visual: this.visualFor(p.categoryId, i),
            tag: i === 0 ? 'Juara 1' : undefined,
          })),
        },
      },
    };
  }

  async exportReports(ownerId: string, query: any) {
    const shop = await this.getOwnedShop(ownerId);
    const type =
      query.type === 'keuangan' || query.type === 'finance'
        ? 'finance'
        : 'orders';
    const from = parseDateStartWib(query.from);
    const to = parseDateEndWib(query.to);
    const startDate = from ?? new Date();
    const endDate = to ?? new Date();
    const rangeDays =
      Math.floor((endDate.getTime() - startDate.getTime()) / 86400000) + 1;
    if (endDate.getTime() < startDate.getTime())
      throw new BadRequestException('Rentang tanggal tidak valid.');
    if (rangeDays > 90)
      throw new BadRequestException('Rentang ekspor maksimal 90 hari.');
    const header =
      type === 'finance'
        ? ['Tanggal', 'Jenis', 'Kategori', 'Deskripsi', 'Nominal', 'Sumber']
        : [
            'Kode Pesanan',
            'Tanggal',
            'Nama Pelanggan',
            'Status',
            'Jumlah Item',
            'Total',
          ];
    const rows: string[][] = [];
    if (type === 'finance') {
      const entries = await this.prisma.financeTransaction.findMany({
        where: { shopId: shop.id, date: { gte: startDate, lte: endDate } },
        orderBy: { date: 'asc' },
      });
      if (entries.length > 5000)
        throw new BadRequestException(
          'Ekspor melebihi batas 5.000 baris. Persempit rentang ekspor.',
        );
      for (const entry of entries) {
        rows.push([
          this.toWibDateString(entry.date),
          entry.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
          entry.categoryId ?? '-',
          entry.title ?? '',
          String(entry.amount),
          entry.source === 'otomatis' ? 'ORDER' : 'MANUAL',
        ]);
      }
    } else {
      const orders = await this.prisma.order.findMany({
        where: {
          shopId: shop.id,
          status: OrderStatus.selesai,
          createdAt: { gte: startDate, lte: endDate },
        },
        orderBy: { createdAt: 'asc' },
        include: { items: true },
      });
      if (orders.length > 5000)
        throw new BadRequestException(
          'Ekspor melebihi batas 5.000 baris. Persempit rentang ekspor.',
        );
      for (const order of orders) {
        rows.push([
          order.code,
          this.toWibDateString(order.createdAt),
          order.customerName,
          order.status,
          String(order.items.reduce((sum, item) => sum + item.quantity, 0)),
          String(order.total),
        ]);
      }
    }
    const lines = [header.map((cell) => this.escapeCsv(cell)).join(',')];
    for (const row of rows)
      lines.push(row.map((cell) => this.escapeCsv(cell)).join(','));
    return `\uFEFF${lines.join('\r\n')}`;
  }

  private escapeCsv(value: any): string {
    const raw = String(value ?? '');
    if (/[",\r\n]/.test(raw)) return `"${raw.replace(/"/g, '""')}"`;
    return raw;
  }

  private toWibDateString(value: Date): string {
    const shifted = new Date(value.getTime() + 7 * 60 * 60 * 1000);
    const year = shifted.getUTCFullYear();
    const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const day = String(shifted.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  async getStorefrontPreview(ownerId: string) {
    const shop = await this.getOwnedShop(ownerId);
    const products = await this.prisma.product.findMany({
      where: { shopId: shop.id, isActive: true },
      orderBy: { createdAt: 'desc' },
      include: { category: true },
    });
    return {
      data: {
        shop: this.mapShop(shop),
        products: products.map((p) => ({
          id: p.id,
          name: p.name,
          price: p.price,
          stock: p.stock,
          minStock: p.minStock,
          stockUnit: p.stockUnit,
          category: p.category?.name ?? '-',
          imageUrl: p.imageUrl ?? null,
          images: Array.isArray(p.images) ? p.images : [],
        })),
      },
    };
  }

  /**
   * Rekap kunjungan storefront hari ini (WIB): total hari ini, total kemarin
   * sebagai pembanding, persentase naik/turun yang dihitung sistem, dan seri
   * 12 bucket dua jam untuk diagram.
   */
  async storefrontVisits(ownerId: string) {
    const shop = await this.getOwnedShop(ownerId);
    const startToday = startOfDayWib();
    const startYesterday = new Date(startToday.getTime() - 24 * 60 * 60 * 1000);
    const [todayVisits, yesterdayTotal] = await Promise.all([
      this.prisma.shopVisit.findMany({
        where: { shopId: shop.id, createdAt: { gte: startToday } },
        select: { createdAt: true },
      }),
      this.prisma.shopVisit.count({
        where: {
          shopId: shop.id,
          createdAt: { gte: startYesterday, lt: startToday },
        },
      }),
    ]);

    const series = Array.from({ length: 12 }, (_, index) => ({
      label: `${String(index * 2).padStart(2, '0')}-${String(index * 2 + 2).padStart(2, '0')}`,
      count: 0,
    }));
    for (const visit of todayVisits) {
      const hourWib = new Date(
        visit.createdAt.getTime() + 7 * 60 * 60 * 1000,
      ).getUTCHours();
      series[Math.min(11, Math.floor(hourWib / 2))].count += 1;
    }

    const todayTotal = todayVisits.length;
    const changePercent =
      yesterdayTotal === 0
        ? todayTotal > 0
          ? 100
          : 0
        : Math.round(((todayTotal - yesterdayTotal) / yesterdayTotal) * 1000) /
          10;

    return { data: { todayTotal, yesterdayTotal, changePercent, series } };
  }

  /**
   * Kategori mutasi untuk filter riwayat stok pemilik:
   * - penjualan: stok keluar karena pesanan (orderId terisi, delta negatif)
   * - restock: stok masuk non-pesanan (stok awal / tambah stok manual)
   * - penyesuaian: sisanya (koreksi manual, ADJUST staf, stok kembali dari
   *   pesanan batal/kedaluwarsa)
   * Logika sama dengan mapStockMovement staf agar konsisten antar-panel.
   */
  private stockMovementKind(movement: {
    orderId?: string | null;
    delta: number;
    type: string;
  }): 'penjualan' | 'restock' | 'penyesuaian' {
    if (movement.orderId)
      return movement.delta < 0 ? 'penjualan' : 'penyesuaian';
    return movement.type === StockMovementType.IN
      ? 'restock'
      : 'penyesuaian';
  }

  private stockActorRole(role?: string | null): string {
    switch (role) {
      case UserRole.OWNER:
        return 'Pemilik';
      case UserRole.STAFF:
        return 'Staf / Kasir';
      case UserRole.CUSTOMER:
        return 'Pelanggan';
      case UserRole.ADMIN:
        return 'Admin';
      default:
        return 'Sistem';
    }
  }

  private mapStockMovement(m: any) {
    return {
      id: m.id,
      type: m.type,
      kind: this.stockMovementKind(m),
      delta: m.delta,
      quantityDelta: m.delta,
      stockBefore: m.stockBefore,
      stockAfter: m.stockAfter,
      reason: m.reason,
      note: m.note,
      actorId: m.actorId ?? null,
      actor: m.actor ?? null,
      actorRole: m.actor ? this.stockActorRole(m.actor.role) : 'Sistem',
      orderId: m.orderId ?? null,
      orderCode: m.order?.code ?? null,
      createdAt: m.createdAt,
    };
  }

  async listStockMovements(ownerId: string, productId: string, query: any) {
    const shop = await this.getOwnedShop(ownerId);
    const product = await this.prisma.product.findFirst({
      where: { id: productId, shopId: shop.id },
    });
    if (!product) throw new NotFoundException('Produk tidak ditemukan');
    const { page, limit, skip, take } = getPagination(query.page, query.limit);
    const where: Prisma.StockMovementWhereInput = {
      shopId: shop.id,
      productId,
    };
    if (query.type) where.type = query.type;
    const from = parseDateStartWib(query.from);
    const to = parseDateEndWib(query.to);
    if (from || to)
      where.createdAt = {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      };
    const [total, items] = await Promise.all([
      this.prisma.stockMovement.count({ where }),
      this.prisma.stockMovement.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { id: true, name: true, role: true } },
          order: { select: { code: true } },
        },
      }),
    ]);
    const data = items.map((m) => this.mapStockMovement(m));
    return { data, meta: { page, limit, total } };
  }

  private assertNotFutureDate(value: any) {
    const input = new Date(value);
    if (Number.isNaN(input.getTime()))
      throw new BadRequestException('Tanggal tidak valid.');
    const todayWib = new Date(Date.now() + 7 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    if (input.toISOString().slice(0, 10) > todayWib)
      throw new BadRequestException('Tanggal tidak boleh di masa depan.');
  }

  private normalizeNib(value: any, fallback: string | null = null) {
    if (value === undefined) return fallback;
    const raw = String(value ?? '').trim();
    if (!raw) return null;
    const digits = raw.replace(/\D/g, '');
    if (!digits) return null;
    if (!/^\d{13}$/.test(digits))
      throw new BadRequestException('NIB harus 13 digit angka.');
    return digits;
  }

  private assertShopWritable(shop: { status: ShopStatus }) {
    if (shop.status === ShopStatus.nonaktif) {
      throw new ConflictException(
        'Toko nonaktif hanya dapat dilihat. Hubungi admin Ratis untuk mengaktifkan kembali.',
      );
    }
  }

  private async getOwnedShop(ownerId: string) {
    const shop = await this.prisma.shop.findUnique({
      where: { ownerId },
      include: {
        statusHistories: {
          orderBy: { createdAt: 'desc' },
          include: { changedBy: { select: { id: true, name: true } } },
        },
        _count: { select: { products: true, orders: true } },
      },
    });
    if (!shop) throw new NotFoundException('Toko belum terdaftar');
    return shop;
  }

  private async resolveCategory(categoryId?: string, categoryName?: string) {
    if (categoryId) {
      const c = await this.prisma.category.findFirst({
        where: { id: categoryId, isActive: true },
      });
      if (c) return c;
    }
    if (categoryName) {
      const c = await this.prisma.category.findFirst({
        where: { name: categoryName, isActive: true },
      });
      if (c) return c;
    }
    const fallback = await this.prisma.category.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!fallback)
      throw new BadRequestException('Kategori aktif belum tersedia');
    return fallback;
  }
  private async uniqueShopSlug(base: string) {
    let slug = base;
    let i = 2;
    for (;;) {
      const found = await this.prisma.shop.findUnique({ where: { slug } });
      if (!found) return slug;
      slug = `${base}-${i++}`;
    }
  }
  private async generateSku(name: string) {
    const base =
      slugify(name).toUpperCase().replace(/-/g, '').slice(0, 6) || 'PRD';
    return `${base}-${Date.now().toString().slice(-4)}`;
  }
  private async nextOrderCode(tx: Prisma.TransactionClient) {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    for (let i = 0; i < 20; i++) {
      const code = `RTS-${stamp}-${Math.random().toString(36).slice(2, 5).toUpperCase()}${Math.floor(Math.random() * 90 + 10)}`;
      const found = await tx.order.findUnique({ where: { code } });
      if (!found) return code;
    }
    throw new ConflictException('Gagal membuat kode pesanan');
  }
  private async ensureFinanceIncome(
    tx: Prisma.TransactionClient,
    shopId: string,
    actorId: string,
    orderId: string,
  ) {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) return;
    const ref = `ORD-${order.code}`;
    const exists = await tx.financeTransaction.findFirst({
      where: { shopId, reference: ref },
    });
    if (exists) return;
    const paidPayment = await tx.payment.findFirst({
      where: { orderId: order.id, status: 'dibayar' },
      orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
    });
    await tx.financeTransaction.create({
      data: {
        shopId,
        type: FinanceTransactionType.income,
        source: FinanceTransactionSource.otomatis,
        reference: ref,
        title: `Pesanan Selesai - ${order.customerName}`,
        detail: order.code,
        amount: order.total,
        categoryId: null,
        paymentMethod: mapFinancePaymentMethod(
          paidPayment?.method ?? order.paymentMethod,
        ),
        paymentLabel: financePaymentLabel(
          paidPayment?.method,
          order.paymentMethod,
        ),
        date: new Date(),
        timeLabel:
          new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          }) + ' WIB',
        createdById: actorId,
      },
    });
  }
  private mapUser(u: any) {
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      isActive: u.isActive,
      phone: u.phone ?? null,
    };
  }
  private mapShop(s: any) {
    return {
      id: s.id,
      name: s.name,
      slug: s.slug,
      description: s.description,
      phone: s.phone,
      email: s.email,
      address: s.address,
      addressNote: s.addressNote,
      nib: s.nib,
      photoUrl: s.photoUrl,
      status: s.status,
      statusReason: s.statusReason,
      verifiedAt: s.verifiedAt,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      operationalHours: s.operationalHours,
      profileData: s.profileData,
    };
  }
  private mapShopDetail(shop: any) {
    return {
      ...this.mapShop(shop),
      summary: {
        productCount: shop._count?.products ?? 0,
        orderCount: shop._count?.orders ?? 0,
      },
      statusHistory: (shop.statusHistories || []).map((h: any) => ({
        id: h.id,
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        reason: h.reason,
        changedBy: h.changedBy,
        createdAt: h.createdAt,
      })),
    };
  }
  private mapProduct(p: any) {
    return {
      id: p.id,
      name: p.name,
      sku: p.sku || '-',
      category: p.category?.name || '-',
      categoryId: p.categoryId,
      price: p.price,
      detail: p.detail || 'per pcs',
      stock: p.stock,
      stockUnit: p.stockUnit,
      minStock: p.minStock,
      sold: p.sold,
      discountPercent: p.discountPercent ?? null,
      flashSaleEndsAt: p.flashSaleEndsAt ?? null,
      soldUnit: p.stockUnit,
      soldPeriod: 'total',
      etalase: p.etalaseStatus,
      description: p.description,
      imageUrl: p.imageUrl ?? null,
      images: Array.isArray(p.images) ? p.images : [],
      favorite: p.favorite,
      seasonal: p.seasonal,
      isActive: p.isActive,
    };
  }
  private mapOrder(o: any, withHistory = false) {
    return {
      id: o.id,
      code: o.code,
      createdAt: o.createdAt,
      customerName: o.customerName,
      customerPhone: o.customerPhone || '-',
      fulfillment: o.fulfillment,
      address: o.address || undefined,
      items: (o.items || []).map((i: any) => ({
        id: i.id,
        productId: i.productId,
        name: i.productName,
        qty: i.quantity,
        unitPrice: i.unitPrice,
        note: i.note || undefined,
      })),
      total: o.total,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      status: o.status,
      isNew: o.status === OrderStatus.pending,
      note: o.note || undefined,
      cancelReason: o.cancelReason || undefined,
      ...(withHistory
        ? {
            statusHistory: (o.statusHistories || []).map((h: any) => ({
              id: h.id,
              fromStatus: h.fromStatus,
              toStatus: h.toStatus,
              note: h.note,
              changedBy: h.changedBy,
              createdAt: h.createdAt,
            })),
          }
        : {}),
    };
  }
  private mapFinance(x: any) {
    return {
      id: x.id,
      reference: x.reference,
      type: x.type,
      title: x.title,
      detail: x.detail || undefined,
      vendor: x.vendor || undefined,
      invoiceNumber: x.invoiceNumber || undefined,
      amount: x.amount,
      categoryId: x.categoryId,
      source: x.source,
      date: x.date.toISOString().slice(0, 10),
      time:
        x.timeLabel ||
        new Date(x.createdAt).toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }) + ' WIB',
      paymentMethodId: x.paymentMethod,
      paymentMethod: x.paymentLabel || x.paymentMethod || '-',
    };
  }
  private mapStaff(s: any) {
    const role = s.staffRole || 'Kasir & Layanan Pesanan';
    return {
      id: s.id,
      name: s.name,
      email: s.email,
      phone: s.phone || '-',
      avatarColor: s.avatarColor || 'green',
      avatarInitials: s.name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((x: string) => x[0]?.toUpperCase())
        .join(''),
      role,
      access: this.roleAccess(role),
      lastActive: s.staffLastActive
        ? new Date(s.staffLastActive).toLocaleString('id-ID')
        : 'Belum ada aktivitas',
      lastActiveDevice: s.staffLastActiveDevice || '',
      status: s.isActive ? 'Aktif' : 'Nonaktif',
      shiftId: s.staffShiftId || 'pagi',
      workDays: Array.isArray(s.staffWorkDays) ? s.staffWorkDays : [],
      branch: s.staffBranch || '',
      internalNote: s.staffInternalNote || '',
    };
  }
  private mapStaffDetail(s: any, storeName: string) {
    const base = this.mapStaff(s);
    const metrics = [
      { key: 'orders', label: 'Pesanan', value: 128, tone: 'default' },
      { key: 'rating', label: 'Rating', value: 4.8, tone: 'good' },
      { key: 'attendance', label: 'Kehadiran', value: '98%', tone: 'good' },
    ];
    const activities = [
      {
        id: 'a1',
        category: 'order',
        kind: 'Pesanan',
        tagTone: 'green',
        time: 'Hari ini, 10:20 WIB',
        title: 'Memproses pesanan',
        description: 'Memproses pesanan masuk dari pelanggan.',
      },
      {
        id: 'a2',
        category: 'stock',
        kind: 'Stok',
        tagTone: 'amber',
        time: 'Kemarin, 16:10 WIB',
        title: 'Memperbarui stok',
        description: 'Melakukan penyesuaian stok produk.',
      },
    ];
    return {
      staff: base,
      staffCode: `STF-${s.id.slice(-4).toUpperCase()}`,
      roleLevel: base.role,
      joinedAt: new Date(s.createdAt).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
      tenure: '-',
      shiftName: base.shiftId,
      shiftTime: '-',
      branch: base.branch || storeName,
      internalNote: base.internalNote || '-',
      internalNoteUpdated: new Date(s.updatedAt).toLocaleDateString('id-ID'),
      metrics,
      accessModules: base.access.map((a: string) => ({
        label: a,
        enabled: true,
      })),
      restrictedModules: ['Laporan', 'Pengaturan'].map((a) => ({
        label: a,
        enabled: false,
      })),
      activities,
      session: {
        isLoggedIn: s.isActive,
        lastLogin: new Date(s.updatedAt).toLocaleString('id-ID'),
        device: s.staffLastActiveDevice || '-',
        ip: '-',
        appVersion: 'Web',
        location: base.branch || storeName,
      },
      quotaPosition: `1 dari 5`,
    };
  }
  private roleAccess(role: string) {
    if (role.includes('Dapur') || role.includes('Stok'))
      return ['Pesanan', 'Penyesuaian Stok', 'Opname Bahan'];
    if (role.includes('Packing'))
      return ['Pesanan', 'Cetak Resi', 'Status Kirim'];
    return ['Pesanan', 'POS Kasir', 'Chat Pelanggan'];
  }
  private async assertStaffQuota(shopId: string) {
    const active = await this.prisma.user.count({
      where: { staffShopId: shopId, role: UserRole.STAFF, isActive: true },
    });
    if (active >= 5)
      throw new ConflictException('Kuota staf aktif sudah penuh.');
  }
  private visualFor(_categoryId: string, i: number) {
    return ['lapis', 'pastel', 'risol', 'brownies'][i % 4];
  }

  /** Normalisasi ke E.164: 08xx -> +628xx, 62xx -> +62xx, format lain +<digits>. */
  private normalizePhone(raw: string): string | null {
    const stripped = raw.replace(/[\s().-]/g, '');
    let digits: string;
    if (stripped.startsWith('+')) {
      digits = stripped.slice(1);
    } else if (stripped.startsWith('62')) {
      digits = stripped;
    } else if (stripped.startsWith('0')) {
      digits = `62${stripped.slice(1)}`;
    } else if (stripped.startsWith('8')) {
      // Nomor lokal tanpa 0 di depan (mis. form register owner yang
      // menampilkan awalan +62 terpisah): 8xx -> +628xx.
      digits = `62${stripped}`;
    } else {
      digits = stripped;
    }
    if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
    return `+${digits}`;
  }

  private normalizePhoneOrThrow(raw: string): string {
    const phone = this.normalizePhone(raw);
    if (!phone) {
      throw new BadRequestException('Format nomor HP tidak valid.');
    }
    return phone;
  }

  private maskPhone(phoneE164: string): string {
    if (phoneE164.length <= 8) return `${phoneE164.slice(0, 3)}••••`;
    return `${phoneE164.slice(0, 5)}••••${phoneE164.slice(-4)}`;
  }

  private generateOtpCode(): string {
    return String(randomInt(100000, 1000000));
  }

  private hashOtp(phone: string, code: string): string {
    const secret = this.config.get<string>('JWT_SECRET') ?? 'ratis-dev-secret-ganti';
    return createHmac('sha256', secret)
      .update(`${phone}:${code}`)
      .digest('hex');
  }

  private otpMatches(phone: string, code: string, expectedHash: string): boolean {
    const actual = Buffer.from(this.hashOtp(phone, code), 'hex');
    const expected = Buffer.from(expectedHash, 'hex');
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  }
  private mapOwnerNotification(item: any) {
    const data = (item.data ?? null) as {
      orderId?: string;
      productId?: string;
    } | null;
    return {
      id: item.id,
      type: item.type,
      title: item.title,
      message: item.message,
      data,
      isRead: item.isRead,
      createdAt: item.createdAt,
      time: new Date(item.createdAt).toLocaleString('id-ID'),
      to: data?.orderId
        ? `/owner/pesanan/${data.orderId}`
        : data?.productId
          ? '/owner/produk'
          : '/owner/toko',
    };
  }
}
