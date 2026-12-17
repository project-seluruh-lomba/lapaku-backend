import { ConflictException } from '@nestjs/common';
import { OrderStatus, Prisma, PrismaClient } from '@prisma/client';

type DbClient = Prisma.TransactionClient | PrismaClient;

export type MarkPaidOrderRef = {
  id: string;
  code: string;
  total: number;
  paymentMethod: string;
  paymentStatus: string;
  status: OrderStatus;
};

/**
 * Tandai pembayaran pesanan lunas oleh staf/pemilik (pembayaran manual di kasir
 * atau transfer yang sudah terverifikasi di luar sistem).
 * Dipakai di dalam transaksi pemanggil yang sudah memvalidasi lingkup toko.
 * Mengembalikan pesanan terbarui (tanpa relasi) untuk notifikasi.
 */
export async function markOrderPaidAsLunas(
  db: DbClient,
  order: MarkPaidOrderRef,
  actorId: string,
) {
  if (order.status === OrderStatus.dibatalkan) {
    throw new ConflictException('Pesanan sudah dibatalkan');
  }
  if (['dibayar', 'lunas', 'refund'].includes(order.paymentStatus)) {
    throw new ConflictException('Pembayaran pesanan ini sudah tercatat lunas');
  }

  const now = new Date();
  const updated = await db.order.update({
    where: { id: order.id },
    data: {
      paymentStatus: 'dibayar',
      statusHistories: {
        create: {
          fromStatus: order.status,
          toStatus: order.status,
          note: 'Pembayaran ditandai lunas oleh toko',
          changedById: actorId,
        },
      },
    },
  });

  const openRow = await db.payment.findFirst({
    where: {
      orderId: order.id,
      status: { in: ['belum', 'menunggu', 'gagal'] },
    },
    orderBy: { createdAt: 'desc' },
  });
  if (openRow) {
    await db.payment.update({
      where: { id: openRow.id },
      data: {
        status: 'dibayar',
        paidAt: now,
        method: openRow.method ?? order.paymentMethod,
      },
    });
  } else {
    await db.payment.create({
      data: {
        orderId: order.id,
        orderCode: order.code,
        gateway: 'manual',
        method: order.paymentMethod,
        amount: order.total,
        status: 'dibayar',
        paidAt: now,
      },
    });
  }
  return updated;
}
