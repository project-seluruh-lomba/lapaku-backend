import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { CreateSnapDto } from './dto/create-snap.dto';

export type SnapTransactionResult = {
  token: string;
  redirectUrl: string;
};

export type MappedPaymentStatus = 'dibayar' | 'menunggu' | 'gagal' | 'expired' | 'refund';

type MidtransConfig = {
  serverKey: string;
  clientKey: string;
  signatureKey: string;
  isProduction: boolean;
};

/**
 * Integrasi Midtrans Snap (sandbox dulu untuk pengujian role pelanggan).
 * Server key hanya di backend (env MIDTRANS_SERVER_KEY); client key bersifat
 * publik (dipakai frontend untuk memuat snap.js) dan dikembalikan endpoint Snap.
 */
@Injectable()
export class MidtransService {
  private readonly logger = new Logger(MidtransService.name);

  constructor(private config?: ConfigService) {}

  private readConfig(): MidtransConfig | null {
    const read = (key: string) =>
      (this.config?.get<string>(key) ?? process.env[key] ?? '').trim();
    const serverKey = read('MIDTRANS_SERVER_KEY');
    const clientKey = read('MIDTRANS_CLIENT_KEY');
    if (!serverKey || !clientKey) return null;
    const isProduction = ['true', '1', 'yes'].includes(
      read('MIDTRANS_IS_PRODUCTION').toLowerCase(),
    );
    return { serverKey, clientKey, signatureKey: read('MIDTRANS_SIGNATURE_KEY'), isProduction };
  }

  isConfigured(): boolean {
    return this.readConfig() !== null;
  }

  clientKey(): string | null {
    return this.readConfig()?.clientKey ?? null;
  }

  isProduction(): boolean {
    return this.readConfig()?.isProduction ?? false;
  }

  snapScriptUrl(): string {
    return this.isProduction()
      ? 'https://app.midtrans.com/snap/snap.js'
      : 'https://app.sandbox.midtrans.com/snap/snap.js';
  }

  private requireConfig(): MidtransConfig {
    const config = this.readConfig();
    if (!config) {
      throw new ServiceUnavailableException(
        'Pembayaran online (Midtrans) belum dikonfigurasi',
      );
    }
    return config;
  }

  /** Buat transaksi Snap; gross_amount dihitung dari item_details agar tidak pernah meleset. */
  async createSnapTransaction(dto: CreateSnapDto): Promise<SnapTransactionResult> {
    const config = this.requireConfig();
    const grossAmount = dto.items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );
    if (grossAmount <= 0) {
      throw new BadRequestException('Total pesanan harus lebih dari nol');
    }

    const baseUrl = config.isProduction
      ? 'https://app.midtrans.com'
      : 'https://app.sandbox.midtrans.com';
    const auth = Buffer.from(`${config.serverKey}:`).toString('base64');

    let response: Response;
    try {
      response = await fetch(`${baseUrl}/snap/v1/transactions`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transaction_details: { order_id: dto.orderId, gross_amount: grossAmount },
          item_details: dto.items.map((item) => ({
            id: (item.id || item.name).slice(0, 50),
            price: item.price,
            quantity: item.quantity,
            name: item.name.slice(0, 50),
          })),
          customer_details: {
            first_name: dto.customer.firstName,
            ...(dto.customer.lastName ? { last_name: dto.customer.lastName } : {}),
            email: dto.customer.email,
            ...(dto.customer.phone ? { phone: dto.customer.phone } : {}),
          },
          ...(dto.enabledPayments && dto.enabledPayments.length > 0
            ? { enabled_payments: dto.enabledPayments }
            : {}),
        }),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new BadGatewayException('Tidak bisa menghubungi Midtrans. Coba lagi sebentar.');
    }

    const payload = (await response.json().catch(() => null)) as {
      token?: string;
      redirect_url?: string;
      status_message?: string;
      message?: string;
    } | null;

    if (!response.ok || !payload?.token) {
      const detail = payload?.status_message || payload?.message || `HTTP ${response.status}`;
      this.logger.warn(`Midtrans create transaction gagal untuk ${dto.orderId}: ${detail}`);
      throw new BadGatewayException(`Midtrans menolak transaksi: ${detail}`);
    }

    return { token: payload.token, redirectUrl: payload.redirect_url ?? '' };
  }

  /**
   * Verifikasi signature webhook Midtrans: SHA512(order_id + status_code + gross_amount + secret).
   * Sejak portal baru, secret-nya adalah Signature Secret Key (MIDTRANS_SIGNATURE_KEY);
   * Server Key diterima sebagai fallback transisi (merchant lama / retry sebelum rotasi).
   */
  verifyNotificationSignature(input: {
    orderId: string;
    statusCode: string;
    grossAmount: string;
    signatureKey: string;
  }): boolean {
    const config = this.readConfig();
    if (!config) return false;
    const actualBuf = Buffer.from(input.signatureKey ?? '');
    const candidates = [...new Set([config.signatureKey, config.serverKey].filter(Boolean))];
    return candidates.some((secret) => {
      const expected = createHash('sha512')
        .update(`${input.orderId}${input.statusCode}${input.grossAmount}${secret}`)
        .digest('hex');
      const expectedBuf = Buffer.from(expected);
      return (
        expectedBuf.length === actualBuf.length &&
        timingSafeEqual(expectedBuf, actualBuf)
      );
    });
  }

  /** Pemetaan status transaksi Midtrans ke paymentStatus Lapaku (PRD P16). */
  mapTransactionStatus(input: {
    transactionStatus?: string;
    fraudStatus?: string;
  }): MappedPaymentStatus {
    switch (input.transactionStatus) {
      case 'capture':
        return input.fraudStatus === 'challenge' ? 'menunggu' : 'dibayar';
      case 'settlement':
        return 'dibayar';
      case 'pending':
      case 'authorize':
        return 'menunggu';
      case 'deny':
      case 'cancel':
      case 'failure':
        return 'gagal';
      case 'expire':
        return 'expired';
      case 'refund':
      case 'partial_refund':
        return 'refund';
      default:
        return 'menunggu';
    }
  }

  ensureNotificationConfig(): void {
    this.requireConfig();
  }
}
