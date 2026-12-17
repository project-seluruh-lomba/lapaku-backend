import { Module } from '@nestjs/common';
import { MidtransService } from './midtrans.service';
import { PaymentExpiryService } from './payment-expiry.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  controllers: [PaymentsController],
  providers: [MidtransService, PaymentsService, PaymentExpiryService],
  exports: [MidtransService, PaymentsService],
})
export class PaymentsModule {}
