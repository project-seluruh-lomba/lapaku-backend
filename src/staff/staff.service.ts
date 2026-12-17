import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FinancePaymentMethod,
  FinanceTransactionSource,
  FinanceTransactionType,
  NotificationType,
  OrderStatus,
  Prisma,
  ShopStatus,
  StockMovementType,
  UserRole,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import {
  getPagination,
  parseDateEndWib,
  parseDateStartWib,
  startOfDayWib,
} from '../common/utils/helpers';
import {
  notifyCustomer,
  notifyCustomerOrderStatus,
  notifyLowStock,
  notifyShopUsers,
} from '../common/utils/notifications';
import { markOrderPaidAsLunas } from '../payments/mark-order-paid.util';
import { StaffAdjustStockDto } from './dto/staff-adjust-stock.dto';
import { StaffChangePasswordDto } from './dto/staff-change-password.dto';
import { StaffNotificationQueryDto } from './dto/staff-notification-query.dto';
import { StaffOrderQueryDto } from './dto/staff-order-query.dto';
import { StaffProductQueryDto } from './dto/staff-product-query.dto';
import { StaffStockMovementQueryDto } from './dto/staff-stock-movement-query.dto';
import { StaffUpdateOrderStatusDto } from './dto/staff-update-order-status.dto';

type ProductWithCategory = Prisma.ProductGetPayload<Record<string, never>> & {
  category?: { id: string; name: string; slug: string } | null;
};

type OrderPayload = Prisma.OrderGetPayload<{ include: { items: true } }> & {
  statusHistories?: Array<
    Prisma.OrderStatusHistoryGetPayload<Record<string, never>> & {
      changedBy?: { id: string; name: string } | null;
    }
  >;
};

type StockMovementPayload = Prisma.StockMovementGetPayload<
  Record<string, never>
> & {
  actor?: { id: string; name: string } | null;
  order?: { id: string; code: string } | null;
};

type NotificationPayload = Prisma.NotificationGetPayload<Record<string, never>>;

@Injectable()
export class StaffService {
  constructor(private prisma: PrismaService) {}

  async dashboard(userId: string) {
    const { shop } = await this.getContext(userId);
    const today = startOfDayWib();
    const [
      pendingOrders,
      processingOrders,
      todayOrders,
      completedTodayOrders,
      recentOrders,
      unreadNotifications,
      statusGroups,
      products,
    ] = await Promise.all([
      this.prisma.order.count({
        where: { shopId: shop.id, status: OrderStatus.pending },
      }),
      this.prisma.order.count({
        where: { shopId: shop.id, status: OrderStatus.diproses },
      }),
      this.prisma.order.count({
        where: { shopId: shop.id, createdAt: { gte: today } },
      }),
      this.prisma.order.count({
        where: {
          shopId: shop.id,
          status: OrderStatus.selesai,
          completedAt: { gte: today },
        },
      }),
      this.prisma.order.findMany({
        where: {
          shopId: shop.id,
          status: { in: [OrderStatus.pending, OrderStatus.diproses] },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: { items: true },
      }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
      this.prisma.order.groupBy({
        by: ['status'],
        where: { shopId: shop.id },
        _count: { _all: true },
      }),
      this.prisma.product.findMany({
        where: { shopId: shop.id },
        select: {
          id: true,
          name: true,
          stock: true,
          minStock: true,
          stockUnit: true,
          updatedAt: true,
          category: { select: { name: true } },
        },
        orderBy: [{ stock: 'asc' }, { updatedAt: 'desc' }],
      }),
    ]);

    const lowStockItems = products
      .filter((product) => product.stock <= product.minStock)
      .map((product) => ({
        id: product.id,
        name: product.name,
        category: product.category?.name ?? '-',
        remaining: product.stock,
        minimum: product.minStock,
        unit: product.stockUnit,
        level:
          product.stock <= 0 ||
          product.stock <= Math.max(1, Math.floor(product.minStock / 2))
            ? 'kritis'
            : 'hampir',
        updatedAt: product.updatedAt,
      }));

    const statusCounts: Record<string, number> = {
      pending: 0,
      diproses: 0,
      selesai: 0,
      dibatalkan: 0,
    };
    for (const row of statusGroups) statusCounts[row.status] = row._count._all;

    return {
      data: {
        shop: {
          id: shop.id,
          name: shop.name,
          slug: shop.slug,
          status: shop.status,
          statusReason: shop.statusReason,
        },
        summary: {
          pendingOrders,
          processingOrders,
          needAction: pendingOrders + processingOrders,
          todayOrders,
          completedTodayOrders,
          lowStockCount: lowStockItems.length,
          unreadNotifications,
          statusCounts,
          generatedAt: new Date(),
        },
        recentOrders: recentOrders.map((order) => this.mapOrder(order)),
        lowStockItems,
      },
    };
  }

  async shop(userId: string) {
    const { shop } = await this.getContext(userId);
    const detail = await this.prisma.shop.findUnique({
      where: { id: shop.id },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        phone: true,
        email: true,
        address: true,
        addressNote: true,
        nib: true,
        photoUrl: true,
        status: true,
        statusReason: true,
        verifiedAt: true,
        operationalHours: true,
        createdAt: true,
        updatedAt: true,
        statusHistories: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            fromStatus: true,
            toStatus: true,
            reason: true,
            createdAt: true,
            changedBy: { select: { id: true, name: true } },
          },
        },
      },
    });

    return { data: detail };
  }

  async categories(userId: string) {
    const { shop } = await this.getContext(userId);
    const categories = await this.prisma.category.findMany({
      where: { products: { some: { shopId: shop.id } } },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, slug: true, isActive: true },
    });
    return { data: categories };
  }

  async listProducts(userId: string, query: StaffProductQueryDto) {
    const { shop } = await this.getContext(userId);
    const { page, limit, skip, take } = getPagination(query.page, query.limit);
    const where: Prisma.ProductWhereInput = { shopId: shop.id };
    const summaryPromise = this.getProductSummary(shop.id);

    if (query.q?.trim()) {
      const q = query.q.trim();
      where.OR = [
        { name: { contains: q } },
        { sku: { contains: q } },
        { category: { name: { contains: q } } },
      ];
    }
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.isActive === 'true') where.isActive = true;
    if (query.isActive === 'false') where.isActive = false;

    let total = 0;
    let items: ProductWithCategory[] = [];

    if (query.stockStatus && query.stockStatus !== 'semua') {
      const all = await this.prisma.product.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        include: { category: { select: { id: true, name: true, slug: true } } },
      });
      const filtered = all.filter((product) => {
        if (query.stockStatus === 'habis') return product.stock <= 0;
        if (query.stockStatus === 'menipis') {
          return product.stock > 0 && product.stock <= product.minStock;
        }
        return product.stock > product.minStock;
      });
      total = filtered.length;
      items = filtered.slice(skip, skip + take);
    } else if (query.lowStock === 'true' || query.lowStock === 'false') {
      const all = await this.prisma.product.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        include: { category: { select: { id: true, name: true, slug: true } } },
      });
      const filtered = all.filter((product) =>
        query.lowStock === 'true'
          ? product.stock <= product.minStock
          : product.stock > product.minStock,
      );
      total = filtered.length;
      items = filtered.slice(skip, skip + take);
    } else {
      [total, items] = await Promise.all([
        this.prisma.product.count({ where }),
        this.prisma.product.findMany({
          where,
          skip,
          take,
          orderBy: { updatedAt: 'desc' },
          include: {
            category: { select: { id: true, name: true, slug: true } },
          },
        }),
      ]);
    }

    return {
      data: items.map((product) => this.mapProduct(product)),
      meta: { page, limit, total },
      summary: await summaryPromise,
    };
  }

  async getProduct(userId: string, productId: string) {
    const { shop } = await this.getContext(userId);
    const product = await this.prisma.product.findFirst({
      where: { id: productId, shopId: shop.id },
      include: {
        category: {
          select: { id: true, name: true, slug: true, isActive: true },
        },
      },
    });
    if (!product) throw new NotFoundException('Produk tidak ditemukan');
    return { data: this.mapProduct(product) };
  }

  async stockMovements(
    userId: string,
    productId: string,
    query: StaffStockMovementQueryDto,
  ) {
    const { shop } = await this.getContext(userId);
    const product = await this.prisma.product.findFirst({
      where: { id: productId, shopId: shop.id },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Produk tidak ditemukan');

    const { page, limit, skip, take } = getPagination(query.page, query.limit);
    const where: Prisma.StockMovementWhereInput = {
      shopId: shop.id,
      productId,
    };

    if (query.type === 'penjualan') {
      where.orderId = { not: null };
      where.delta = { lt: 0 };
    } else if (query.type === 'pembatalan') {
      where.orderId = { not: null };
      where.delta = { gt: 0 };
    } else if (query.type === 'stok_awal') {
      where.orderId = null;
      where.reason = 'Stok awal';
    } else if (query.type === 'penyesuaian') {
      where.orderId = null;
      where.NOT = { reason: 'Stok awal' };
    } else if (query.type) {
      where.type = query.type;
    }

    const from = parseDateStartWib(query.from);
    const to = parseDateEndWib(query.to);
    if (from || to) {
      where.createdAt = {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      };
    }

    const [total, items] = await this.prisma.$transaction([
      this.prisma.stockMovement.count({ where }),
      this.prisma.stockMovement.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { id: true, name: true } },
          order: { select: { id: true, code: true } },
        },
      }),
    ]);

    return {
      data: items.map((movement) => this.mapStockMovement(movement)),
      meta: { page, limit, total },
    };
  }

  async adjustStock(
    userId: string,
    productId: string,
    dto: StaffAdjustStockDto,
  ) {
    const { shop } = await this.getWritableContext(userId);

    const result = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: productId, shopId: shop.id },
        include: { category: { select: { id: true, name: true, slug: true } } },
      });
      if (!product) throw new NotFoundException('Produk tidak ditemukan');

      const nextStock = product.stock + dto.quantityDelta;
      if (nextStock < 0) {
        throw new BadRequestException('Stok tidak boleh negatif');
      }

      const updated = await tx.product.updateMany({
        where: { id: product.id, shopId: shop.id, stock: product.stock },
        data: { stock: nextStock },
      });
      if (updated.count === 0) {
        throw new ConflictException('Stok sudah berubah, muat ulang data');
      }

      const movement = await tx.stockMovement.create({
        data: {
          shopId: shop.id,
          productId: product.id,
          type: StockMovementType.ADJUST,
          delta: dto.quantityDelta,
          stockBefore: product.stock,
          stockAfter: nextStock,
          reason: dto.reason.trim(),
          note: dto.note?.trim() || null,
          actorId: userId,
        },
      });

      await notifyLowStock(tx, {
        shopId: shop.id,
        productId: product.id,
        productName: product.name,
        stockBefore: product.stock,
        stockAfter: nextStock,
        minStock: product.minStock,
        unit: product.stockUnit,
      });
      return { product: { ...product, stock: nextStock }, movement };
    });

    return {
      data: {
        product: this.mapProduct(result.product),
        movement: this.mapStockMovement(result.movement),
      },
    };
  }

  async listOrders(userId: string, query: StaffOrderQueryDto) {
    const { shop } = await this.getContext(userId);
    const { page, limit, skip, take } = getPagination(query.page, query.limit);
    const where: Prisma.OrderWhereInput = { shopId: shop.id };
    const dateWhere: Prisma.OrderWhereInput = { shopId: shop.id };

    if (query.status && query.status !== 'semua') where.status = query.status;
    if (query.fulfillment && query.fulfillment !== 'semua') {
      where.fulfillment = query.fulfillment;
    }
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
    if (from || to) {
      const createdAt = {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      };
      where.createdAt = createdAt;
      dateWhere.createdAt = createdAt;
    }

    const [total, items, grouped, completedOrders] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { items: true },
      }),
      this.prisma.order.groupBy({
        by: ['status'],
        where: dateWhere,
        _count: { _all: true },
      }),
      this.prisma.order.findMany({
        where: {
          ...dateWhere,
          status: OrderStatus.selesai,
          completedAt: { not: null },
        },
        select: { createdAt: true, completedAt: true },
      }),
    ]);

    const statusCounts: Record<string, number> = {
      semua: 0,
      pending: 0,
      diproses: 0,
      selesai: 0,
      dibatalkan: 0,
    };
    for (const row of grouped) {
      statusCounts[row.status] = row._count._all;
      statusCounts.semua += row._count._all;
    }

    const prepDurations = completedOrders
      .map((order) => {
        if (!order.completedAt) return null;
        const minutes =
          (order.completedAt.getTime() - order.createdAt.getTime()) / 60000;
        return Number.isFinite(minutes) && minutes >= 0 ? minutes : null;
      })
      .filter((value): value is number => value !== null);
    const averagePrepMinutes =
      prepDurations.length > 0
        ? Math.round(
            (prepDurations.reduce((sum, value) => sum + value, 0) /
              prepDurations.length) *
              10,
          ) / 10
        : null;

    return {
      data: items.map((order) => this.mapOrder(order)),
      meta: { page, limit, total },
      summary: {
        statusCounts,
        averagePrepMinutes,
        generatedAt: new Date().toISOString(),
      },
    };
  }

  async getOrder(userId: string, orderId: string) {
    const { shop } = await this.getContext(userId);
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, shopId: shop.id },
      include: {
        items: true,
        statusHistories: {
          orderBy: { createdAt: 'asc' },
          include: { changedBy: { select: { id: true, name: true } } },
        },
      },
    });
    if (!order) throw new NotFoundException('Pesanan tidak ditemukan');
    return { data: this.mapOrder(order, true) };
  }

  async updateOrderStatus(
    userId: string,
    orderId: string,
    dto: StaffUpdateOrderStatusDto,
  ) {
    const { shop } = await this.getWritableContext(userId);
    const reason = dto.reason?.trim();

    if (
      dto.status === OrderStatus.dibatalkan &&
      (!reason || reason.length < 10 || reason.length > 300)
    ) {
      throw new BadRequestException(
        'Alasan pembatalan wajib diisi 10 sampai 300 karakter',
      );
    }

    const allowed: Record<OrderStatus, OrderStatus[]> = {
      [OrderStatus.pending]: [OrderStatus.diproses, OrderStatus.dibatalkan],
      [OrderStatus.diproses]: [OrderStatus.selesai, OrderStatus.dibatalkan],
      [OrderStatus.selesai]: [],
      [OrderStatus.dibatalkan]: [],
    };

    const updated = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, shopId: shop.id },
        include: { items: true },
      });
      if (!order) throw new NotFoundException('Pesanan tidak ditemukan');
      if (!allowed[order.status].includes(dto.status)) {
        throw new ConflictException(
          'Status pesanan sudah berubah. Muat ulang detail pesanan.',
        );
      }

      if (dto.status === OrderStatus.dibatalkan) {
        for (const item of order.items) {
          if (!item.productId) continue;
          const product = await tx.product.findUnique({
            where: { id: item.productId },
          });
          if (!product) continue;
          await tx.product.update({
            where: { id: product.id },
            data: { stock: { increment: item.quantity } },
          });
          await tx.stockMovement.create({
            data: {
              shopId: shop.id,
              productId: product.id,
              orderId: order.id,
              type: StockMovementType.IN,
              delta: item.quantity,
              stockBefore: product.stock,
              stockAfter: product.stock + item.quantity,
              reason: `Pembatalan ${order.code}`,
              note: reason || null,
              actorId: userId,
            },
          });
        }
      }

      if (dto.status === OrderStatus.selesai) {
        await this.ensureFinanceIncome(tx, shop.id, userId, order.id);
        for (const item of order.items) {
          if (!item.productId) continue;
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
          status: dto.status,
          cancelReason:
            dto.status === OrderStatus.dibatalkan ? reason : order.cancelReason,
          paymentStatus:
            dto.status === OrderStatus.dibatalkan
              ? order.paymentStatus === 'dibayar' ||
                order.paymentStatus === 'lunas'
                ? 'refund'
                : 'gagal'
              : dto.status === OrderStatus.selesai
                ? 'dibayar'
                : order.paymentStatus,
          completedAt:
            dto.status === OrderStatus.selesai ? now : order.completedAt,
          cancelledAt:
            dto.status === OrderStatus.dibatalkan ? now : order.cancelledAt,
          statusHistories: {
            create: {
              fromStatus: order.status,
              toStatus: dto.status,
              note: reason || null,
              changedById: userId,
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

    if (dto.status === OrderStatus.dibatalkan) {
      await notifyShopUsers(this.prisma, {
        shopId: shop.id,
        type: NotificationType.order_cancelled,
        title: 'Pesanan dibatalkan',
        message: `${updated.code} dibatalkan oleh staf. Alasan: ${reason}`,
        data: { orderId: updated.id, orderCode: updated.code, source: 'auto' },
      });
    }

    if (updated.customerId && dto.status !== OrderStatus.pending) {
      await notifyCustomerOrderStatus(this.prisma, {
        customerId: updated.customerId,
        shopId: shop.id,
        orderId: updated.id,
        orderCode: updated.code,
        status: dto.status,
        reason,
      });
    }

    return { data: this.mapOrder(updated, true) };
  }

  /** Tandai pembayaran lunas tanpa mengubah status pesanan (pembayaran manual terverifikasi di kasir). */
  async markOrderPaid(userId: string, orderId: string) {
    const { shop } = await this.getWritableContext(userId);
    const updated = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, shopId: shop.id },
      });
      if (!order) throw new NotFoundException('Pesanan tidak ditemukan');
      await markOrderPaidAsLunas(tx, order, userId);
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

  async listNotifications(userId: string, query: StaffNotificationQueryDto) {
    await this.getContext(userId);
    const { page, limit, skip, take } = getPagination(query.page, query.limit);
    const where: Prisma.NotificationWhereInput = {
      userId,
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
      this.prisma.notification.count({ where: { userId, isRead: false } }),
    ]);

    return {
      data: items.map((notification) => this.mapNotification(notification)),
      meta: { page, limit, total },
      summary: { unread },
    };
  }

  async markNotificationRead(userId: string, notificationId: string) {
    await this.getContext(userId);
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
    });
    if (!notification)
      throw new NotFoundException('Notifikasi tidak ditemukan');
    const updated = await this.prisma.notification.update({
      where: { id: notification.id },
      data: { isRead: true },
    });
    return { data: this.mapNotification(updated) };
  }

  async markAllNotificationsRead(userId: string) {
    await this.getContext(userId);
    const updated = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { data: { updated: updated.count } };
  }

  async profile(userId: string) {
    const { user, shop } = await this.getContext(userId);
    return {
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          avatarColor: user.avatarColor,
          role: user.role,
          staffRole: user.staffRole,
          staffShiftId: user.staffShiftId,
          staffWorkDays: user.staffWorkDays,
          staffBranch: user.staffBranch,
          staffLastActive: user.staffLastActive,
          isActive: user.isActive,
          createdAt: user.createdAt,
        },
        shop: {
          id: shop.id,
          name: shop.name,
          slug: shop.slug,
          status: shop.status,
          statusReason: shop.statusReason,
          createdAt: shop.createdAt,
        },
      },
    };
  }

  async changePassword(userId: string, dto: StaffChangePasswordDto) {
    const { user } = await this.getContext(userId);
    if (!user.passwordHash) {
      throw new BadRequestException('Password lama tidak sesuai');
    }
    const matches = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );
    if (!matches) throw new BadRequestException('Password lama tidak sesuai');
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'Password baru harus berbeda dari password lama',
      );
    }
    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });
    return { data: { message: 'Kata sandi berhasil diubah' } };
  }

  private async getContext(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { staffShop: true },
    });
    if (!user || user.role !== UserRole.STAFF) {
      throw new ForbiddenException('Akses khusus staf');
    }
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');
    if (!user.staffShopId || !user.staffShop) {
      throw new ForbiddenException('Akun staf belum terhubung ke toko');
    }
    return { user, shop: user.staffShop };
  }

  private async getWritableContext(userId: string) {
    const context = await this.getContext(userId);
    if (context.shop.status !== ShopStatus.aktif) {
      throw new ForbiddenException(
        'Toko sedang tidak aktif. Panel staf berada dalam mode baca-saja.',
      );
    }
    return context;
  }

  private async ensureFinanceIncome(
    tx: Prisma.TransactionClient,
    shopId: string,
    actorId: string,
    orderId: string,
  ) {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) return;
    const reference = `ORD-${order.code}`;
    const existing = await tx.financeTransaction.findFirst({
      where: { shopId, reference },
    });
    if (existing) return;

    const now = new Date();
    await tx.financeTransaction.create({
      data: {
        shopId,
        type: FinanceTransactionType.income,
        source: FinanceTransactionSource.otomatis,
        reference,
        title: `Pesanan Selesai - ${order.customerName}`,
        detail: order.code,
        amount: order.total,
        categoryId: null,
        paymentMethod: this.mapPaymentMethod(order.paymentMethod),
        paymentLabel: order.paymentMethod,
        date: now,
        timeLabel:
          now.toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          }) + ' WIB',
        createdById: actorId,
      },
    });
  }

  private mapPaymentMethod(value?: string | null): FinancePaymentMethod | null {
    const normalized = (value || '').toLowerCase();
    if (normalized.includes('kas') || normalized.includes('tunai'))
      return FinancePaymentMethod.kas;
    if (normalized.includes('qris')) return FinancePaymentMethod.qris;
    if (normalized.includes('transfer') || normalized.includes('bank')) {
      return FinancePaymentMethod.transfer;
    }
    return null;
  }

  private async getProductSummary(shopId: string) {
    const today = startOfDayWib();
    const [products, adjustmentsToday] = await Promise.all([
      this.prisma.product.findMany({
        where: { shopId },
        select: { stock: true, minStock: true, isActive: true },
      }),
      this.prisma.stockMovement.count({
        where: {
          shopId,
          type: StockMovementType.ADJUST,
          createdAt: { gte: today },
        },
      }),
    ]);

    let totalActive = 0;
    let lowStock = 0;
    let outOfStock = 0;
    let safeStock = 0;

    for (const product of products) {
      if (product.isActive) totalActive += 1;
      if (product.stock <= 0) outOfStock += 1;
      else if (product.stock <= product.minStock) lowStock += 1;
      else safeStock += 1;
    }

    return {
      totalProducts: products.length,
      totalActive,
      lowStock,
      outOfStock,
      safeStock,
      adjustmentsToday,
      generatedAt: new Date(),
    };
  }

  private mapProduct(product: ProductWithCategory) {
    const stockStatus =
      product.stock <= 0
        ? 'habis'
        : product.stock <= product.minStock
          ? 'menipis'
          : 'aman';
    return {
      id: product.id,
      name: product.name,
      sku: product.sku || '-',
      category: product.category?.name || '-',
      categoryId: product.categoryId,
      categorySlug: product.category?.slug ?? null,
      price: product.price,
      detail: product.detail || 'per pcs',
      description: product.description,
      stock: product.stock,
      stockUnit: product.stockUnit,
      minStock: product.minStock,
      sold: product.sold,
      soldUnit: product.stockUnit,
      etalase: product.etalaseStatus,
      isActive: product.isActive,
      favorite: product.favorite,
      seasonal: product.seasonal,
      stockStatus,
      isLowStock: product.stock <= product.minStock,
      isOutOfStock: product.stock <= 0,
      updatedAt: product.updatedAt,
    };
  }

  private mapOrder(order: OrderPayload, withHistory = false) {
    const items = order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      name: item.productName,
      qty: item.quantity,
      unitPrice: item.unitPrice,
      subtotal: item.quantity * item.unitPrice,
      note: item.note || null,
    }));
    return {
      id: order.id,
      code: order.code,
      createdAt: order.createdAt,
      completedAt: order.completedAt ?? null,
      cancelledAt: order.cancelledAt ?? null,
      customerName: order.customerName,
      customerPhone: order.customerPhone || '-',
      fulfillment: order.fulfillment,
      address: order.address || null,
      note: order.note || null,
      items,
      itemCount: items.reduce((sum, item) => sum + item.qty, 0),
      total: order.total,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      status: order.status,
      isNew: order.status === OrderStatus.pending,
      cancelReason: order.cancelReason || null,
      ...(withHistory
        ? {
            statusHistory: (order.statusHistories || []).map((history) => ({
              id: history.id,
              fromStatus: history.fromStatus,
              toStatus: history.toStatus,
              note: history.note,
              changedBy: history.changedBy,
              createdAt: history.createdAt,
            })),
          }
        : {}),
    };
  }

  private mapStockMovement(movement: StockMovementPayload) {
    const kind = movement.orderId
      ? movement.delta < 0
        ? 'penjualan'
        : 'pembatalan'
      : movement.reason === 'Stok awal'
        ? 'stok_awal'
        : 'penyesuaian';
    return {
      id: movement.id,
      type: movement.type,
      kind,
      delta: movement.delta,
      quantityDelta: movement.delta,
      stockBefore: movement.stockBefore,
      stockAfter: movement.stockAfter,
      reason: movement.reason,
      note: movement.note,
      actor: movement.actor ?? null,
      orderId: movement.orderId ?? null,
      orderCode: movement.order?.code ?? null,
      createdAt: movement.createdAt,
    };
  }

  private mapNotification(notification: NotificationPayload) {
    const data = (notification.data ?? null) as {
      orderId?: string;
      orderCode?: string;
    } | null;
    return {
      id: notification.id,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      data,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
      orderId: data?.orderId ?? null,
      orderCode: data?.orderCode ?? null,
      to: data?.orderId ? `/staff/pesanan/${data.orderId}` : '/staff/pesanan',
    };
  }
}
