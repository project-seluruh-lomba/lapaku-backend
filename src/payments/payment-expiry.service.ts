import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PAYMENT_EXPIRY_MS, PaymentsService } from './payments.service';

/**
 * Scheduler auto-batal pesanan online yang belum dibayar melewati 24 jam.
 * Interval pemeriksaan dapat diatur lewat PAYMENT_EXPIRY_INTERVAL_MS
 * (default 60 detik); pemeriksaan juga dijalankan sekali saat aplikasi naik.
 */
@Injectable()
export class PaymentExpiryService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PaymentExpiryService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

  onModuleInit() {
    const intervalMs = Number(process.env.PAYMENT_EXPIRY_INTERVAL_MS ?? 60000);
    const safeInterval =
      Number.isFinite(intervalMs) && intervalMs >= 5000 ? intervalMs : 60000;
    this.timer = setInterval(() => {
      void this.sweep();
    }, safeInterval);
    this.timer.unref?.();
    void this.sweep();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async sweep(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const cutoff = new Date(Date.now() - PAYMENT_EXPIRY_MS);
      const due = await this.prisma.order.findMany({
        where: {
          paymentMethod: 'Online',
          status: OrderStatus.pending,
          paymentStatus: { in: ['menunggu', 'gagal'] },
          createdAt: { lt: cutoff },
        },
        select: { id: true },
        take: 100,
        orderBy: { createdAt: 'asc' },
      });
      let expiredCount = 0;
      for (const order of due) {
        try {
          if (await this.payments.expireUnpaidOrder(order.id))
            expiredCount += 1;
        } catch (error) {
          this.logger.error(
            `Gagal kedaluwarsakan pesanan ${order.id}: ${(error as Error).message}`,
          );
        }
      }
      return expiredCount;
    } finally {
      this.running = false;
    }
  }
}
