import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { OwnerController } from './owner.controller';
import { OwnerService } from './owner.service';
import { AdminLogService } from '../common/services/admin-log.service';
import { OtpSenderService } from '../auth/services/otp-sender.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: (config.get<string>('JWT_EXPIRES_IN') ??
            '8h') as unknown as any,
        },
      }),
    }),
  ],
  controllers: [OwnerController],
  providers: [OwnerService, AdminLogService, OtpSenderService],
  exports: [OwnerService, JwtModule],
})
export class OwnerModule {}
