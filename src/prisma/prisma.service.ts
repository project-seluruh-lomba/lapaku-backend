import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  async onModuleInit(): Promise<void> {
    const maxAttempts = 5;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await this.$connect();
        return;
      } catch (error) {
        if (attempt === maxAttempts) {
          throw error;
        }

        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * Transaksi interaktif diberi timeout lebih panjang dari default Prisma
   * (5 detik). Di database produksi yang jauh + cold start serverless,
   * pembuatan pesanan (belasan query berurutan + notifikasi di dalam
   * transaksi) mudah melewati 5 detik dan gagal P2028 — persis yang
   * membuat checkout pembayaran online membalas 500. Opsi eksplisit
   * pemanggil selalu dihormati; transaksi bentuk array tidak diubah.
   */
  $transaction<R>(
    fn: (tx: Prisma.TransactionClient) => Promise<R>,
    options?: {
      maxWait?: number;
      timeout?: number;
      isolationLevel?: Prisma.TransactionIsolationLevel;
    },
  ): Promise<R>;
  $transaction<P extends Prisma.PrismaPromise<any>[]>(
    values: [...P],
    options?: { isolationLevel?: Prisma.TransactionIsolationLevel },
  ): Promise<{ [K in keyof P]: Awaited<P[K]> }>;
  $transaction(arg: any, options?: any): any {
    if (typeof arg === 'function') {
      return super.$transaction(arg, {
        timeout: 30_000,
        maxWait: 15_000,
        ...(options ?? {}),
      });
    }
    return super.$transaction(arg, options);
  }
}
