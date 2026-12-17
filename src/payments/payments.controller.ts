import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  Logger,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  CurrentUser,
  type AuthUser,
} from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CreateSnapDto, MidtransNotificationDto } from './dto/create-snap.dto';
import { MidtransService } from './midtrans.service';
import { PaymentsService } from './payments.service';

@ApiTags('Payments (Midtrans)')
@Controller('payments/midtrans')
export class PaymentsController {
  private readonly logger = new Logger(PaymentsController.name);

  constructor(
    private readonly midtrans: MidtransService,
    private readonly payments: PaymentsService,
  ) {}

  /**
   * Buat transaksi Snap untuk pesanan pelanggan (uji integrasi sandbox).
   * Mengembalikan token + client key publik + URL snap.js sesuai environment
   * (sandbox/production) untuk dibuka frontend lewat snap.pay().
   */
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('snap')
  async createSnap(@CurrentUser() user: AuthUser, @Body() dto: CreateSnapDto) {
    if (user.role !== 'CUSTOMER') {
      throw new ForbiddenException(
        'Pembayaran online hanya untuk akun pelanggan',
      );
    }
    // Nominal & item selalu dari pesanan server; respons Snap dicatat sebagai Payment.
    const snap = await this.payments.createSnapForOrder(user.id, dto);
    return {
      ...snap,
      clientKey: this.midtrans.clientKey() ?? '',
      isProduction: this.midtrans.isProduction(),
      snapScriptUrl: this.midtrans.snapScriptUrl(),
    };
  }

  /**
   * Webhook Midtrans (publik, diverifikasi signature SHA512).
   * Status hasil petakan diterapkan ke record Payment + paymentStatus pesanan
   * (termasuk auto-batal saat kedaluwarsa) secara idempoten.
   */
  @Public()
  @HttpCode(200)
  @Post('notification')
  async handleNotification(@Body() dto: MidtransNotificationDto) {
    this.midtrans.ensureNotificationConfig();
    const valid = this.midtrans.verifyNotificationSignature({
      orderId: dto.order_id ?? '',
      statusCode: dto.status_code ?? '',
      grossAmount: dto.gross_amount ?? '',
      signatureKey: dto.signature_key ?? '',
    });
    if (!valid) {
      throw new UnauthorizedException('Signature webhook Midtrans tidak valid');
    }
    const mappedStatus = this.midtrans.mapTransactionStatus({
      transactionStatus: dto.transaction_status,
      fraudStatus: dto.fraud_status,
    });
    const { applied } = await this.payments.applyNotification(
      dto,
      mappedStatus,
    );
    this.logger.log(
      `Webhook Midtrans order=${dto.order_id} payment=${dto.payment_type ?? '-'} status=${dto.transaction_status ?? '-'} -> ${mappedStatus} applied=${applied}`,
    );
    return { received: true, mappedStatus, applied };
  }
}
