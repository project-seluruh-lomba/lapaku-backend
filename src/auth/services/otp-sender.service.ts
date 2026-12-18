import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type OtpSendResult = {
  deliveredVia: 'fonnte' | 'dev';
  /** Hanya terisi pada mode demo eksplisit (OTP_DEV_EXPOSE_CODE=true tanpa token Fonnte). */
  devOtp?: string;
};

/**
 * Pengirim OTP nomor HP via WhatsApp Fonnte.
 * Docs: POST https://api.fonnte.com/send, header `Authorization: <TOKEN>`
 * (tanpa Bearer), form field target/message/countryCode.
 *
 * Bila FONNTE_TOKEN belum diisi:
 * - OTP_DEV_EXPOSE_CODE=true  -> kode dicatat ke log server dan dikembalikan
 *   sebagai devOtp agar alur demo tetap bisa diuji (JANGAN aktifkan di
 *   production publik — sama saja menonaktifkan verifikasi HP).
 * - selain itu -> 503, pendaftaran OTP ditolak dengan jelas.
 */
@Injectable()
export class OtpSenderService {
  private readonly logger = new Logger(OtpSenderService.name);

  constructor(private config: ConfigService) {}

  async sendWhatsAppOtp(
    phoneE164: string,
    code: string,
  ): Promise<OtpSendResult> {
    const token = this.config.get<string>('FONNTE_TOKEN')?.trim();

    if (!token) {
      const exposeDev =
        this.config.get<string>('OTP_DEV_EXPOSE_CODE')?.trim() === 'true';
      if (exposeDev) {
        this.logger.warn(
          `[OTP DEV] OTP untuk ${phoneE164}: ${code} (mode demo, FONNTE_TOKEN belum diisi)`,
        );
        return { deliveredVia: 'dev', devOtp: code };
      }
      throw new ServiceUnavailableException(
        'Layanan OTP WhatsApp belum dikonfigurasi (FONNTE_TOKEN kosong).',
      );
    }

    const form = new FormData();
    // Fonnte menerima target lokal (0812...) + countryCode, atau internasional
    // tanpa tanda +. Kita kirim digit internasional polos agar konsisten E.164.
    form.append('target', phoneE164.replace(/^\+/, ''));
    form.append(
      'message',
      `Kode verifikasi Lapaku kamu ${code}. Jangan bagikan kode ini ke siapa pun. Berlaku 5 menit.`,
    );
    form.append('countryCode', '62');

    let body: Record<string, unknown>;
    try {
      const response = await fetch('https://api.fonnte.com/send', {
        method: 'POST',
        headers: { Authorization: token },
        body: form,
      });
      body = (await response.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      if (!response.ok) {
        throw new BadGatewayException(
          `Fonnte menolak pengiriman OTP (HTTP ${response.status}).`,
        );
      }
    } catch (error) {
      if (error instanceof BadGatewayException) throw error;
      this.logger.error('Gagal menghubungi Fonnte', error as Error);
      throw new BadGatewayException(
        'Gagal mengirim OTP via WhatsApp. Coba lagi beberapa saat.',
      );
    }

    const status = body.status ?? body.Status;
    if (status !== true) {
      const reason =
        (typeof body.reason === 'string' && body.reason) ||
        (typeof body.detail === 'string' && body.detail) ||
        'pengiriman ditolak Fonnte';
      this.logger.error(`Fonnte gagal kirim OTP ke ${phoneE164}: ${reason}`);
      throw new BadGatewayException(
        'Gagal mengirim OTP via WhatsApp. Periksa nomor HP/token Fonnte lalu coba lagi.',
      );
    }

    return { deliveredVia: 'fonnte' };
  }
}
