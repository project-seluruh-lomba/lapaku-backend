import {
  NotificationType,
  OrderStatus,
  Prisma,
  PrismaClient,
  UserRole,
} from '@prisma/client';

type DbClient = Prisma.TransactionClient | PrismaClient;

export async function notifyShopUsers(
  db: DbClient,
  params: {
    shopId: string;
    type: NotificationType;
    title: string;
    message: string;
    data?: Prisma.InputJsonValue;
    recipients?: string[];
    includeStaff?: boolean;
  },
) {
  const recipients = new Set<string>(params.recipients ?? []);
  if (!params.recipients) {
    const shop = await db.shop.findUnique({
      where: { id: params.shopId },
      select: { ownerId: true },
    });
    if (shop) recipients.add(shop.ownerId);
    if (params.includeStaff) {
      const staff = await db.user.findMany({
        where: {
          staffShopId: params.shopId,
          role: UserRole.STAFF,
          isActive: true,
        },
        select: { id: true },
      });
      staff.forEach((member) => recipients.add(member.id));
    }
  }
  if (recipients.size === 0) return;
  await db.notification.createMany({
    data: Array.from(recipients).map((userId) => ({
      userId,
      shopId: params.shopId,
      type: params.type,
      title: params.title,
      message: params.message,
      data: params.data ?? Prisma.JsonNull,
    })),
  });
}

export async function notifyCustomer(
  db: DbClient,
  params: {
    customerId: string;
    shopId: string;
    type: NotificationType;
    title: string;
    message: string;
    data?: Prisma.InputJsonValue;
  },
) {
  await db.notification.create({
    data: {
      userId: params.customerId,
      shopId: params.shopId,
      type: params.type,
      title: params.title,
      message: params.message,
      data: params.data ?? Prisma.JsonNull,
    },
  });
}

export async function notifyCustomerOrderStatus(
  db: DbClient,
  params: {
    customerId: string;
    shopId: string;
    orderId: string;
    orderCode: string;
    status: OrderStatus;
    reason?: string | null;
  },
) {
  const entries: Partial<
    Record<
      OrderStatus,
      { type: NotificationType; title: string; message: string }
    >
  > = {
    [OrderStatus.diproses]: {
      type: NotificationType.order_processed,
      title: 'Pesanan sedang diproses',
      message: `Pesanan ${params.orderCode} sedang diproses oleh toko.`,
    },
    [OrderStatus.selesai]: {
      type: NotificationType.order_completed,
      title: 'Pesanan selesai',
      message: `Pesanan ${params.orderCode} telah selesai.`,
    },
    [OrderStatus.dibatalkan]: {
      type: NotificationType.order_cancelled,
      title: 'Pesanan dibatalkan',
      message: params.reason
        ? `Pesanan ${params.orderCode} dibatalkan: ${params.reason}`
        : `Pesanan ${params.orderCode} dibatalkan oleh toko.`,
    },
  };
  const entry = entries[params.status];
  if (!entry) return;
  await notifyCustomer(db, {
    customerId: params.customerId,
    shopId: params.shopId,
    type: entry.type,
    title: entry.title,
    message: entry.message,
    data: {
      orderId: params.orderId,
      orderCode: params.orderCode,
      source: 'auto',
    },
  });
}

export async function notifyLowStock(
  db: DbClient,
  params: {
    shopId: string;
    productId: string;
    productName: string;
    stockBefore: number;
    stockAfter: number;
    minStock: number;
    unit: string;
  },
) {
  if (params.minStock <= 0) return;
  if (!(
    params.stockBefore > params.minStock && params.stockAfter <= params.minStock
  ))
    return;
  const existing = await db.notification.count({
    where: {
      shopId: params.shopId,
      type: NotificationType.low_stock,
      isRead: false,
      data: { path: '$."productId"', equals: params.productId },
    },
  });
  if (existing > 0) return;
  await notifyShopUsers(db, {
    shopId: params.shopId,
    type: NotificationType.low_stock,
    title: 'Stok menipis',
    message: `${params.productName} tersisa ${params.stockAfter} ${params.unit}.`,
    data: { productId: params.productId, source: 'auto' },
  });
}
