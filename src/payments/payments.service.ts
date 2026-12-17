import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  NotificationType,
  OrderStatus,
  StockMovementType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { notifyCustomer, notifyShopUsers } from '../common/utils/notifications';
import type {
  CreateSnapDto,
  MidtransNotificationDto,
} from './dto/create-snap.dto';
import {
  MidtransService,
  type MappedPaymentStatus,
  type SnapTransactionResult,
} from './midtrans.service';
import {
  financePaymentLabel,
  mapFinancePaymentMethod,
} from '../common/utils/finance-payment-method';

/** Batas waktu pembayaran online sebelum pesanan dibatalkan otomatis (24 jam). */
export const PAYMENT_EXPIRY_MS = 24 * 60 * 60 * 1000;

/**
 * Persistensi pembayaran (B8): pembuatan Snap memakai item & total pesanan
 * dari server (bukan kiriman klien), webhook memperbarui Payment + paymentStatus
 * pesanan secara idempoten, dan kedaluwarsa 24 jam membatalkan pesanan.
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly midtrans: MidtransService,
  ) {}

  /**
   * Buat transaksi Snap untuk pesanan milik pelanggan yang bersangkutan.
   * Nominal selalu dari baris pesanan server; item kiriman klien diabaikan
   * untuk perhitungan (tetap divalidasi bentuknya oleh DTO).
   */
  async createSnapForOrder(
    customerId: string,
    dto: CreateSnapDto,
  ): Promise<SnapTransactionResult> {
    const order = await this.prisma.order.findFirst({
      where: { code: dto.orderId, customerId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Pesanan tidak ditemukan');
    if (order.paymentMethod !== 'Online') {
      throw new ConflictException('Pesanan ini bukan pembayaran online');
    }
    if (order.status === OrderStatus.dibatalkan) {
      throw new ConflictException('Pesanan sudah dibatalkan');
    }
    if (order.status === OrderStatus.selesai) {
      throw new ConflictException('Pesanan sudah selesai');
    }
    if (['dibayar', 'refund'].includes(order.paymentStatus)) {
      throw new ConflictException('Pesanan ini sudah dibayar');
    }

    const serverItems = order.items.map((item) => ({
      id: item.productId ?? item.id,
      name: item.productName,
      price: item.unitPrice,
      quantity: item.quantity,
    }));
    const grossAmount = serverItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );
    if (grossAmount !== order.total) {
      this.logger.error(
        `Total pesanan ${order.code} tidak konsisten: item=${grossAmount} total=${order.total}`,
      );
      throw new ConflictException(
        'Total pesanan tidak konsisten, hubungi toko',
      );
    }

    const snap = await this.midtrans.createSnapTransaction({
      ...dto,
      items: serverItems,
    });

    await this.prisma.payment.create({
      data: {
        orderId: order.id,
        orderCode: order.code,
        gateway: 'midtrans',
        amount: grossAmount,
        status: 'menunggu',
        snapToken: snap.token,
      },
    });
    if (['gagal', 'belum'].includes(order.paymentStatus)) {
      await this.prisma.order.update({
        where: { id: order.id },
        data: { paymentStatus: 'menunggu' },
      });
    }
    return snap;
  }

  /**
   * Terapkan notifikasi Midtrans (signature sudah diverifikasi controller)
   * ke record Payment + paymentStatus pesanan. Idempoten terhadap notifikasi
   * ganda/berurutan yang sudah mencapai status akhir.
   */
  async applyNotification(
    dto: MidtransNotificationDto,
    mappedStatus: MappedPaymentStatus,
  ): Promise<{ applied: boolean }> {
    const code = dto.order_id?.trim();
    if (!code) return { applied: false };
    const order = await this.prisma.order.findFirst({
      where: { code },
      include: { items: true },
    });
    if (!order) {
      this.logger.warn(`Webhook Midtrans untuk pesanan tak dikenal: ${code}`);
      return { applied: false };
    }
    const gross = Number.parseFloat(dto.gross_amount ?? '');
    if (Number.isFinite(gross) && Math.round(gross) !== order.total) {
      this.logger.error(
        `Nominal webhook ${code} tidak cocok: webhook=${dto.gross_amount} pesanan=${order.total}`,
      );
      return { applied: false };
    }
    if (mappedStatus === 'expired') {
      const expired = await this.expireUnpaidOrder(order.id, { force: true });
      return { applied: expired };
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const latest = await tx.payment.findFirst({
        where: { orderId: order.id },
        orderBy: { createdAt: 'desc' },
      });
      const openRow =
        latest && ['menunggu', 'gagal', 'belum'].includes(latest.status)
          ? latest
          : null;
      const patchFromWebhook = {
        transactionId: dto.transaction_id ?? openRow?.transactionId ?? null,
        method: dto.payment_type ?? openRow?.method ?? null,
        rawStatus: dto.transaction_status ?? null,
      };
      const current = order.paymentStatus;
      const alreadyFinalPaid = current === 'dibayar';

      if (mappedStatus === 'dibayar') {
        if (!alreadyFinalPaid) {
          await tx.order.update({
            where: { id: order.id },
            data: {
              paymentStatus: 'dibayar',
              statusHistories: {
                create: {
                  fromStatus: order.status,
                  toStatus: order.status,
                  note: 'Pembayaran online diterima (Midtrans)',
                  changedById: order.customerId ?? null,
                },
              },
            },
          });
        }
        if (openRow) {
          await tx.payment.update({
            where: { id: openRow.id },
            data: { ...patchFromWebhook, status: 'dibayar', paidAt: now },
          });
        } else if (latest?.status !== 'dibayar') {
          await tx.payment.create({
            data: {
              orderId: order.id,
              orderCode: order.code,
              gateway: 'midtrans',
              amount: order.total,
              status: 'dibayar',
              paidAt: now,
              ...patchFromWebhook,
            },
          });
        }
        // Channel asli (payment_type) untuk klasifikasi keuangan: backfill
        // baris Payment yang sudah lunas lebih dulu (mis. ditandai kasir)
        // dan pemasukan otomatisnya bila sudah terbuat saat pesanan selesai.
        if (dto.payment_type) {
          if (latest?.status === 'dibayar') {
            await tx.payment.update({
              where: { id: latest.id },
              data: {
                method: dto.payment_type,
                rawStatus: dto.transaction_status ?? latest.rawStatus,
              },
            });
          }
          await tx.financeTransaction.updateMany({
            where: { shopId: order.shopId, reference: `ORD-${order.code}` },
            data: {
              paymentMethod: mapFinancePaymentMethod(dto.payment_type),
              paymentLabel: financePaymentLabel(
                dto.payment_type,
                order.paymentMethod,
              ),
            },
          });
        }
        return;
      }

      if (mappedStatus === 'refund') {
        if (current !== 'refund') {
          await tx.order.update({
            where: { id: order.id },
            data: { paymentStatus: 'refund' },
          });
        }
        if (openRow) {
          await tx.payment.update({
            where: { id: openRow.id },
            data: { ...patchFromWebhook, status: 'refund' },
          });
        }
        return;
      }

      // menunggu / gagal: tidak menimpa status akhir dibayar atau pesanan batal.
      if (
        alreadyFinalPaid ||
        current === 'refund' ||
        order.status === OrderStatus.dibatalkan
      ) {
        return;
      }
      await tx.order.update({
        where: { id: order.id },
        data: { paymentStatus: mappedStatus },
      });
      if (openRow) {
        await tx.payment.update({
          where: { id: openRow.id },
          data: { ...patchFromWebhook, status: mappedStatus },
        });
      }
    });
    return { applied: true };
  }

  /**
   * Batalkan pesanan online yang belum dibayar melewati batas 24 jam:
   * stok kembali, record pembayaran menjadi `expired`, toko & pelanggan
   * dinotifikasi. Mengembalikan false bila pesanan sudah tidak memenuhi syarat.
   */
  async expireUnpaidOrder(
    orderId: string,
    options: { force?: boolean } = {},
  ): Promise<boolean> {
    let expired: {
      code: string;
      shopId: string;
      customerId: string | null;
    } | null = null;
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId },
        include: { items: true },
      });
      if (
        !order ||
        order.paymentMethod !== 'Online' ||
        order.status !== OrderStatus.pending ||
        !['menunggu', 'gagal'].includes(order.paymentStatus)
      ) {
        return;
      }
      if (
        !options.force &&
        order.createdAt.getTime() > Date.now() - PAYMENT_EXPIRY_MS
      ) {
        return;
      }
      const now = new Date();
      const claimed = await tx.order.updateMany({
        where: { id: order.id, status: OrderStatus.pending },
        data: {
          status: OrderStatus.dibatalkan,
          paymentStatus: 'expired',
          cancelledAt: now,
          cancelReason: 'Pembayaran online tidak selesai dalam 24 jam',
        },
      });
      if (claimed.count === 0) return;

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
            reason: `Pembayaran kedaluwarsa ${order.code}`,
            actorId: order.customerId ?? null,
          },
        });
      }
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: OrderStatus.pending,
          toStatus: OrderStatus.dibatalkan,
          note: 'Pembayaran online kedaluwarsa (24 jam), pesanan dibatalkan otomatis',
          changedById: null,
        },
      });
      await tx.payment.updateMany({
        where: {
          orderId: order.id,
          status: { in: ['menunggu', 'gagal', 'belum'] },
        },
        data: { status: 'expired' },
      });
      expired = {
        code: order.code,
        shopId: order.shopId,
        customerId: order.customerId ?? null,
      };
    });

    const done = expired as {
      code: string;
      shopId: string;
      customerId: string | null;
    } | null;
    if (!done) return false;
    await notifyShopUsers(this.prisma, {
      shopId: done.shopId,
      type: NotificationType.order_cancelled,
      title: 'Pesanan dibatalkan otomatis',
      message: `Pesanan ${done.code} dibatalkan karena pembayaran online melewati batas 24 jam.`,
      data: { orderId, orderCode: done.code, source: 'auto' },
      includeStaff: true,
    });
    if (done.customerId) {
      await notifyCustomer(this.prisma, {
        customerId: done.customerId,
        shopId: done.shopId,
        type: NotificationType.order_cancelled,
        title: 'Pesanan dibatalkan otomatis',
        message: `Pesanan ${done.code} dibatalkan karena pembayaran online tidak selesai dalam 24 jam.`,
        data: { orderId, orderCode: done.code, source: 'auto' },
      });
    }
    this.logger.log(`Pesanan ${done.code} kedaluwarsa dan dibatalkan otomatis`);
    return true;
  }
}
