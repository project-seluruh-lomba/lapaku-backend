import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationType,
  OrderStatus,
  Prisma,
  ShopStatus,
  StockMovementType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  getPagination,
  parseDateEndWib,
  parseDateStartWib,
} from '../common/utils/helpers';
import {
  notifyCustomer,
  notifyLowStock,
  notifyShopUsers,
} from '../common/utils/notifications';
import { assertPhoneVerified } from '../common/utils/phone-verification';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { CreateOrderDto } from './dto/create-order.dto';
import { ListPublicProductsQueryDto } from './dto/list-products.dto';
import { MyOrdersQueryDto } from './dto/my-orders-query.dto';

/** Kunjungan berulang dari browser yang sama dalam jendela ini dihitung sekali. */
const VISIT_DEDUPE_WINDOW_MS = 30 * 60 * 1000;

type CustomerOrderPayload = Prisma.OrderGetPayload<{
  include: { items: true };
}> & {
  shop?: {
    id: string;
    name: string;
    slug: string;
    address: string | null;
  } | null;
  statusHistories?: Array<
    Prisma.OrderStatusHistoryGetPayload<Record<string, never>> & {
      changedBy?: { id: string; name: string } | null;
    }
  >;
};

/**
 * Harga efektif satu produk: harga Flash Sale bila diskon aktif & belum lewat
 * batasnya, dibulatkan ke ratusan terdekat — rumus yang sama dengan kartu
 * produk frontend (`getFlashSale`) supaya harga tampil = harga server.
 */
export function effectiveProductPrice(
  product: {
    price: number;
    discountPercent?: number | null;
    flashSaleEndsAt?: Date | string | null;
  },
  now: Date = new Date(),
): number {
  const pct = product.discountPercent ?? 0;
  if (pct <= 0 || pct >= 100) return product.price;
  if (
    product.flashSaleEndsAt &&
    new Date(product.flashSaleEndsAt).getTime() <= now.getTime()
  ) {
    return product.price;
  }
  return Math.round((product.price * (100 - pct)) / 100 / 100) * 100;
}

@Injectable()
export class StorefrontService {
  constructor(private prisma: PrismaService) {}

  async listShops(query: { q?: string; page?: number; limit?: number }) {
    const { page, limit, skip, take } = getPagination(query.page, query.limit);
    const where: Prisma.ShopWhereInput = { status: ShopStatus.aktif };
    if (query.q?.trim()) {
      const q = query.q.trim();
      where.OR = [{ name: { contains: q } }, { description: { contains: q } }];
    }
    const [total, shops] = await this.prisma.$transaction([
      this.prisma.shop.count({ where }),
      this.prisma.shop.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          photoUrl: true,
          profileData: true,
          _count: { select: { products: true } },
        },
      }),
    ]);
    return {
      data: shops.map((shop) => ({
        id: shop.id,
        name: shop.name,
        slug: shop.slug,
        description: shop.description,
        photoUrl: shop.photoUrl,
        logoUrl: (shop.profileData as Record<string, any> | null)?.logoUrl ?? null,
        productCount: shop._count.products,
      })),
      meta: { page, limit, total },
    };
  }

  async getShopBySlug(slug: string) {
    const shop = await this.prisma.shop.findFirst({
      where: { slug, status: ShopStatus.aktif },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        address: true,
        photoUrl: true,
        profileData: true,
        products: {
          where: { isActive: true },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            name: true,
            description: true,
            price: true,
            stock: true,
            stockUnit: true,
            minStock: true,
            sold: true,
          discountPercent: true,
          flashSaleEndsAt: true, ratingAvg: true, ratingCount: true, imageUrl: true, images: true,
            category: { select: { id: true, name: true, slug: true } },
          },
        },
      },
    });
    if (!shop) throw new NotFoundException('Toko tidak ditemukan');
    const { profileData, ...shopPublic } = shop;
    return {
      data: {
        ...shopPublic,
        logoUrl: (profileData as Record<string, any> | null)?.logoUrl ?? null,
        products: shop.products.map((product) => ({
          ...product,
          effectivePrice: effectiveProductPrice(product),
        })),
      },
    };
  }

  async listCategories() {
    const categories = await this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, slug: true },
    });
    return { data: categories };
  }

  /**
   * Mencatat kunjungan halaman storefront untuk statistik pemilik toko.
   * Kunjungan berulang dari browser yang sama dalam 30 menit tidak
   * dihitung dua kali agar angka tidak menggelembung saat halaman dibuka ulang.
   */
  async recordVisit(
    slug: string,
    payload: { visitorId?: string; source?: string },
  ) {
    const shop = await this.prisma.shop.findFirst({
      where: { slug, status: ShopStatus.aktif },
      select: { id: true },
    });
    if (!shop) throw new NotFoundException('Toko tidak ditemukan');

    const visitorId = payload.visitorId?.trim().slice(0, 64) || null;
    if (visitorId) {
      const recent = await this.prisma.shopVisit.findFirst({
        where: {
          shopId: shop.id,
          visitorId,
          createdAt: { gte: new Date(Date.now() - VISIT_DEDUPE_WINDOW_MS) },
        },
        select: { id: true },
      });
      if (recent) return { data: { recorded: false } };
    }

    await this.prisma.shopVisit.create({
      data: {
        shopId: shop.id,
        visitorId,
        source: payload.source?.trim().slice(0, 200) || null,
      },
    });
    return { data: { recorded: true } };
  }

  async listProducts(query: ListPublicProductsQueryDto) {
    const { page, limit, skip, take } = getPagination(query.page, query.limit);
    const where: Prisma.ProductWhereInput = {
      isActive: true,
      shop: { status: ShopStatus.aktif },
    };
    if (query.q?.trim()) {
      const q = query.q.trim();
      where.OR = [{ name: { contains: q } }, { description: { contains: q } }];
    }
    if (query.category?.trim()) {
      where.category = { slug: query.category.trim() };
    }

    const [total, products] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          description: true,
          price: true,
          stock: true,
          stockUnit: true,
          minStock: true,
          sold: true,
          discountPercent: true,
          flashSaleEndsAt: true, ratingAvg: true, ratingCount: true, imageUrl: true, images: true,
          category: { select: { id: true, name: true, slug: true } },
          shop: { select: { id: true, name: true, slug: true } },
        },
      }),
    ]);
    return {
      data: products.map((product) => ({
        ...product,
        effectivePrice: effectiveProductPrice(product),
      })),
      meta: { page, limit, total },
    };
  }

  async getShopProduct(slug: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        id: productId,
        isActive: true,
        shop: { slug, status: ShopStatus.aktif },
      },
      select: {
        id: true,
        name: true,
        description: true,
        detail: true,
        price: true,
        stock: true,
        stockUnit: true,
        minStock: true,
        sold: true,
          discountPercent: true,
          flashSaleEndsAt: true, ratingAvg: true, ratingCount: true, imageUrl: true, images: true,
        category: { select: { id: true, name: true, slug: true } },
        shop: {
          select: {
            id: true,
            name: true,
            slug: true,
            address: true,
          },
        },
      },
    });
    if (!product) throw new NotFoundException('Produk tidak ditemukan');
    return {
      data: { ...product, effectivePrice: effectiveProductPrice(product) },
    };
  }

  async createOrder(customerId: string, dto: CreateOrderDto) {
    return this.prisma.$transaction(async (tx) => {
      const customer = await tx.user.findUnique({ where: { id: customerId } });
      if (!customer) throw new NotFoundException('Pelanggan tidak ditemukan');
      assertPhoneVerified(customer, 'membuat pesanan');
      const shop = await tx.shop.findUnique({
        where: { slug: dto.shopSlug },
        select: {
          id: true,
          name: true,
          slug: true,
          address: true,
          status: true,
          ownerId: true,
        },
      });
      if (!shop) throw new NotFoundException('Toko tidak ditemukan');
      if (shop.status !== ShopStatus.aktif)
        throw new ConflictException(
          'Toko sedang tidak aktif sehingga tidak menerima pesanan baru',
        );

      const qtyByProduct = new Map<string, number>();
      for (const item of dto.items)
        qtyByProduct.set(
          item.productId,
          (qtyByProduct.get(item.productId) ?? 0) + item.quantity,
        );
      const productIds = [...qtyByProduct.keys()];
      const products = await tx.product.findMany({
        where: { id: { in: productIds }, shopId: shop.id, isActive: true },
        select: {
          id: true,
          name: true,
          price: true,
          stock: true,
          minStock: true,
          stockUnit: true,
          discountPercent: true,
          flashSaleEndsAt: true, ratingAvg: true, ratingCount: true, imageUrl: true, images: true,
        },
      });
      if (products.length !== productIds.length)
        throw new BadRequestException(
          'Ada produk yang tidak valid atau sudah tidak dijual',
        );

      let total = 0;
      for (const product of products) {
        const qty = qtyByProduct.get(product.id) ?? 0;
        if (product.stock < qty)
          throw new ConflictException(`Stok ${product.name} tidak mencukupi`);
        total += effectiveProductPrice(product) * qty;
      }
      if (total <= 0)
        throw new BadRequestException('Pesanan tidak berisi produk');

      const code = await this.nextOrderCode(tx);
      const fulfillment = dto.fulfillment ?? 'ambil';
      const address =
        fulfillment === 'antar' ? (dto.address?.trim() ?? null) : null;
      const note = dto.note?.trim() || null;
      const paymentMethod = dto.paymentMethod ?? 'Transfer Bank';
      // Kunci kombinasi PRD: tunai hanya untuk ambil di toko; antar wajib bayar di muka.
      if (fulfillment === 'antar' && paymentMethod === 'Tunai')
        throw new BadRequestException(
          'Pengantaran wajib dibayar di muka. Pilih transfer manual atau pembayaran online.',
        );
      const order = await tx.order.create({
        data: {
          code,
          shopId: shop.id,
          customerId,
          customerName: customer.name,
          customerPhone: customer.phone ?? null,
          fulfillment,
          address,
          note,
          paymentMethod,
          // Manual diisi 'belum' (dilunasi toko via panel); online menunggu pembayaran Snap.
          paymentStatus: paymentMethod === 'Online' ? 'menunggu' : 'belum',
          total,
          status: OrderStatus.pending,
          source: 'storefront',
          items: {
            create: products.map((product) => ({
              productId: product.id,
              productName: product.name,
              quantity: qtyByProduct.get(product.id) ?? 0,
              unitPrice: effectiveProductPrice(product),
            })),
          },
          statusHistories: {
            create: {
              fromStatus: null,
              toStatus: OrderStatus.pending,
              note: 'Pesanan dibuat pelanggan',
              changedById: customerId,
            },
          },
        },
        include: { items: true },
      });

      // Record pembayaran awal (B8) — diperbarui webhook Snap / Tandai Dibayar.
      await tx.payment.create({
        data: {
          orderId: order.id,
          orderCode: code,
          gateway: paymentMethod === 'Online' ? 'midtrans' : 'manual',
          method: paymentMethod,
          amount: total,
          status: paymentMethod === 'Online' ? 'menunggu' : 'belum',
        },
      });

      for (const product of products) {
        const qty = qtyByProduct.get(product.id) ?? 0;
        await tx.product.update({
          where: { id: product.id },
          data: { stock: { decrement: qty } },
        });
        await tx.stockMovement.create({
          data: {
            shopId: shop.id,
            productId: product.id,
            orderId: order.id,
            type: 'OUT',
            delta: -qty,
            stockBefore: product.stock,
            stockAfter: product.stock - qty,
            reason: `Pesanan ${code}`,
            actorId: customerId,
          },
        });
        await notifyLowStock(tx, {
          shopId: shop.id,
          productId: product.id,
          productName: product.name,
          stockBefore: product.stock,
          stockAfter: product.stock - qty,
          minStock: product.minStock,
          unit: product.stockUnit,
        });
      }

      await notifyShopUsers(tx, {
        shopId: shop.id,
        type: NotificationType.order_new,
        title: 'Pesanan baru masuk',
        message: `Pesanan ${code} dari ${customer.name} menunggu diproses.`,
        data: { orderId: order.id, orderCode: order.code, source: 'auto' },
        includeStaff: true,
      });

      await notifyCustomer(tx, {
        customerId,
        shopId: shop.id,
        type: NotificationType.order_created,
        title: 'Pesanan berhasil dibuat',
        message: `Pesanan ${code} di ${shop.name} menunggu diproses toko.`,
        data: {
          orderId: order.id,
          orderCode: order.code,
          source: 'storefront',
        },
      });

      const productById = new Map(products.map((item) => [item.id, item]));
      return {
        data: {
          id: order.id,
          code: order.code,
          shop: {
            id: shop.id,
            name: shop.name,
            slug: shop.slug,
            address: shop.address,
          },
          fulfillment: order.fulfillment,
          address: order.address,
          note: order.note,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          total: order.total,
          status: order.status,
          createdAt: order.createdAt,
          items: order.items.map((item) => {
            const product = item.productId
              ? productById.get(item.productId)
              : undefined;
            return {
              id: item.id,
              productId: item.productId,
              name: item.productName,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              subtotal: item.quantity * item.unitPrice,
              stockUnit: product?.stockUnit ?? 'pcs',
            };
          }),
        },
      };
    });
  }

  async listMyFollowing(customerId: string) {
    const follows = await this.prisma.shopFollow.findMany({
      where: { userId: customerId },
      include: { shop: { select: { id: true, name: true, slug: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return {
      data: follows.map((follow) => ({
        shopId: follow.shopId,
        shopSlug: follow.shop.slug,
        shopName: follow.shop.name,
        createdAt: follow.createdAt,
      })),
    };
  }

  async followShop(customerId: string, shopSlug: string) {
    const shop = await this.prisma.shop.findFirst({
      where: { slug: shopSlug, status: ShopStatus.aktif },
      select: { id: true, name: true, slug: true },
    });
    if (!shop) throw new NotFoundException('Toko tidak ditemukan');
    await this.prisma.shopFollow.upsert({
      where: { userId_shopId: { userId: customerId, shopId: shop.id } },
      create: { userId: customerId, shopId: shop.id },
      update: {},
    });
    return {
      data: {
        following: true,
        shopId: shop.id,
        shopSlug: shop.slug,
        shopName: shop.name,
      },
    };
  }

  async unfollowShop(customerId: string, shopSlug: string) {
    const shop = await this.prisma.shop.findUnique({
      where: { slug: shopSlug },
      select: { id: true, name: true, slug: true },
    });
    if (!shop) throw new NotFoundException('Toko tidak ditemukan');
    await this.prisma.shopFollow.deleteMany({
      where: { userId: customerId, shopId: shop.id },
    });
    return {
      data: {
        following: false,
        shopId: shop.id,
        shopSlug: shop.slug,
        shopName: shop.name,
      },
    };
  }

  async listMyOrders(customerId: string, query: MyOrdersQueryDto) {
    const { page, limit, skip, take } = getPagination(query.page, query.limit);
    const where: Prisma.OrderWhereInput = { customerId };
    if (query.status && query.status !== 'semua') where.status = query.status;
    if (query.q?.trim()) where.code = { contains: query.q.trim() };
    const from = parseDateStartWib(query.from);
    const to = parseDateEndWib(query.to);
    if (from || to) {
      where.createdAt = {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      };
    }

    const [total, orders] = await this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          items: true,
          shop: {
            select: {
              id: true,
              name: true,
              slug: true,
              address: true,
            },
          },
        },
      }),
    ]);
    return {
      data: orders.map((order) => this.mapCustomerOrder(order)),
      meta: { page, limit, total },
    };
  }

  async getMyOrder(customerId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, customerId },
      include: {
        items: true,
        shop: {
          select: {
            id: true,
            name: true,
            slug: true,
            phone: true,
            address: true,
          },
        },
        statusHistories: {
          orderBy: { createdAt: 'asc' },
          include: { changedBy: { select: { id: true, name: true } } },
        },
      },
    });
    if (!order) throw new NotFoundException('Pesanan tidak ditemukan');
    return { data: this.mapCustomerOrder(order, true) };
  }

  /**
   * Pesan ulang (P14): susun ulang isi pesanan lama dari data server terbaru.
   * Mengembalikan item yang siap masuk keranjang (jumlah dibatasi stok &
   * 99, harga efektif Flash Sale terkini) beserta item yang dilewati
   * beserta alasannya. Tidak membuat pesanan baru — pelanggan tetap
   * memeriksa keranjang/checkout sebelum memesan lagi.
   */
  async reorderMyOrder(customerId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, customerId },
      include: {
        items: true,
        shop: { select: { id: true, name: true, slug: true, status: true } },
      },
    });
    if (!order) throw new NotFoundException('Pesanan tidak ditemukan');

    const shopActive = order.shop.status === ShopStatus.aktif;
    const qtyByProduct = new Map<string, number>();
    for (const item of order.items) {
      if (!item.productId) continue;
      qtyByProduct.set(
        item.productId,
        (qtyByProduct.get(item.productId) ?? 0) + item.quantity,
      );
    }
    const products = qtyByProduct.size
      ? await this.prisma.product.findMany({
          where: {
            id: { in: [...qtyByProduct.keys()] },
            shopId: order.shopId,
            isActive: true,
          },
          select: {
            id: true,
            name: true,
            price: true,
            stock: true,
            stockUnit: true,
            discountPercent: true,
            flashSaleEndsAt: true,
          },
        })
      : [];
    const productById = new Map(products.map((product) => [product.id, product]));

    const items: Array<{
      productId: string;
      name: string;
      quantity: number;
      unitPrice: number;
      stock: number;
      stockUnit: string;
    }> = [];
    const skipped: Array<{ productId: string | null; name: string; reason: string }> = [];
    for (const item of order.items) {
      const product = item.productId ? productById.get(item.productId) : undefined;
      if (!shopActive) {
        skipped.push({ productId: item.productId, name: item.productName, reason: 'Toko tidak lagi aktif' });
        continue;
      }
      if (!product) {
        skipped.push({ productId: item.productId, name: item.productName, reason: 'Produk sudah tidak dijual' });
        continue;
      }
      if (product.stock <= 0) {
        skipped.push({ productId: product.id, name: item.productName, reason: 'Stok habis' });
        continue;
      }
      if (items.some((entry) => entry.productId === product.id)) continue;
      items.push({
        productId: product.id,
        name: product.name,
        quantity: Math.min(qtyByProduct.get(product.id) ?? item.quantity, product.stock, 99),
        unitPrice: effectiveProductPrice(product),
        stock: product.stock,
        stockUnit: product.stockUnit,
      });
    }

    return {
      data: {
        orderId: order.id,
        shop: { id: order.shop.id, name: order.shop.name, slug: order.shop.slug },
        fulfillment: order.fulfillment,
        address: order.address,
        items,
        skipped,
      },
    };
  }

  async cancelMyOrder(
    customerId: string,
    orderId: string,
    dto: CancelOrderDto,
  ) {
    const cancelReason = dto.cancelReason?.trim() || null;
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, customerId },
        include: { items: true },
      });
      if (!order) throw new NotFoundException('Pesanan tidak ditemukan');
      if (order.status !== OrderStatus.pending) {
        throw new ConflictException(
          'Pesanan sudah diproses atau dibatalkan. Muat ulang detail pesanan.',
        );
      }

      const claimed = await tx.order.updateMany({
        where: { id: order.id, status: OrderStatus.pending },
        data: {
          status: OrderStatus.dibatalkan,
          cancelledAt: new Date(),
          cancelReason,
        },
      });
      if (claimed.count === 0) {
        throw new ConflictException(
          'Pesanan sudah diproses atau dibatalkan. Muat ulang detail pesanan.',
        );
      }

      for (const item of order.items) {
        if (!item.productId) continue;
        const product = await tx.product.findUnique({
          where: { id: item.productId },
          select: { id: true, stock: true },
        });
        if (!product) continue;
        await tx.product.update({
          where: { id: product.id },
          data: { stock: { increment: item.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            shopId: order.shopId,
            productId: product.id,
            orderId: order.id,
            type: StockMovementType.IN,
            delta: item.quantity,
            stockBefore: product.stock,
            stockAfter: product.stock + item.quantity,
            reason: `Pembatalan ${order.code}`,
            note: cancelReason,
            actorId: customerId,
          },
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: OrderStatus.pending,
          toStatus: OrderStatus.dibatalkan,
          note: cancelReason ?? 'Dibatalkan pelanggan',
          changedById: customerId,
        },
      });

      await notifyShopUsers(tx, {
        shopId: order.shopId,
        type: NotificationType.order_cancelled,
        title: 'Pesanan dibatalkan pelanggan',
        message: `Pesanan ${order.code} dibatalkan oleh ${order.customerName}.`,
        data: {
          orderId: order.id,
          orderCode: order.code,
          source: 'storefront',
        },
        includeStaff: true,
      });

      await notifyCustomer(tx, {
        customerId,
        shopId: order.shopId,
        type: NotificationType.order_cancelled,
        title: 'Pesanan dibatalkan',
        message: `Pesanan ${order.code} telah dibatalkan.`,
        data: {
          orderId: order.id,
          orderCode: order.code,
          source: 'storefront',
        },
      });

      const updated = await tx.order.findUnique({
        where: { id: order.id },
        include: {
          items: true,
          shop: {
            select: {
              id: true,
              name: true,
              slug: true,
              address: true,
            },
          },
        },
      });
      if (!updated) throw new NotFoundException('Pesanan tidak ditemukan');
      return { data: this.mapCustomerOrder(updated) };
    });
  }

  /**
   * Konfirmasi pelanggan bahwa pesanan antar sudah diterima (P8).
   * Hanya untuk pesanan `antar` yang sudah berstatus `selesai` (toko menandai
   * selesai saat pesanan diantar/diterima). Idempoten: konfirmasi kedua
   * mengembalikan pesanan apa adanya tanpa mencatat ulang.
   */
  async confirmReceivedOrder(customerId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, customerId },
      include: {
        items: true,
        shop: {
          select: {
            id: true,
            name: true,
            slug: true,
            phone: true,
            address: true,
          },
        },
      },
    });
    if (!order) throw new NotFoundException('Pesanan tidak ditemukan');
    if (order.fulfillment !== 'antar') {
      throw new ConflictException(
        'Konfirmasi penerimaan hanya untuk pesanan yang diantar ke alamat',
      );
    }
    if (order.status !== OrderStatus.selesai) {
      throw new ConflictException(
        'Pesanan belum selesai. Konfirmasi penerimaan setelah toko menandai pesanan selesai.',
      );
    }
    if (order.receivedConfirmedAt) {
      return { data: this.mapCustomerOrder(order) };
    }

    const updated = await this.prisma.order.update({
      where: { id: order.id },
      data: {
        receivedConfirmedAt: new Date(),
        statusHistories: {
          create: {
            fromStatus: OrderStatus.selesai,
            toStatus: OrderStatus.selesai,
            note: 'Pelanggan mengonfirmasi pesanan diterima',
            changedById: customerId,
          },
        },
      },
      include: {
        items: true,
        shop: {
          select: {
            id: true,
            name: true,
            slug: true,
            phone: true,
            address: true,
          },
        },
      },
    });

    await notifyShopUsers(this.prisma, {
      shopId: order.shopId,
      type: NotificationType.order_completed,
      title: 'Pesanan diterima pelanggan',
      message: `Pesanan ${order.code} telah dikonfirmasi diterima oleh pelanggan.`,
      data: { orderId: order.id, orderCode: order.code, source: 'storefront' },
      includeStaff: true,
    });
    return { data: this.mapCustomerOrder(updated) };
  }

  private mapCustomerOrder(order: CustomerOrderPayload, withHistory = false) {
    const items = order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      name: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      subtotal: item.quantity * item.unitPrice,
      note: item.note || null,
    }));
    return {
      id: order.id,
      code: order.code,
      createdAt: order.createdAt,
      completedAt: order.completedAt ?? null,
      receivedConfirmedAt: order.receivedConfirmedAt ?? null,
      cancelledAt: order.cancelledAt ?? null,
      shop: order.shop ?? null,
      customerName: order.customerName,
      customerPhone: order.customerPhone || null,
      fulfillment: order.fulfillment,
      address: order.address || null,
      note: order.note || null,
      items,
      itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
      total: order.total,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      status: order.status,
      cancelReason: order.cancelReason || null,
      ...(withHistory
        ? {
            statusHistory: (order.statusHistories || []).map((history) => ({
              id: history.id,
              fromStatus: history.fromStatus,
              toStatus: history.toStatus,
              note: history.note,
              changedBy: history.changedBy ?? null,
              createdAt: history.createdAt,
            })),
          }
        : {}),
    };
  }

  private async nextOrderCode(tx: Prisma.TransactionClient): Promise<string> {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    for (let i = 0; i < 20; i++) {
      const code = `RTS-${stamp}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const found = await tx.order.findUnique({ where: { code } });
      if (!found) return code;
    }
    throw new ConflictException('Gagal membuat kode pesanan, coba lagi');
  }
}
