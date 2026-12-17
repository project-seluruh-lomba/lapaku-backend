import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CustomerAuthService } from './customer-auth.service';
import { GoogleTokenVerifierService } from './services/google-token-verifier.service';
import { OtpSenderService } from './services/otp-sender.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { AdminLogService } from '../common/services/admin-log.service';
import { OwnerModule } from '../owner/owner.module';

@Module({
  imports: [
    PassportModule,
    MulterModule.register({}),
    OwnerModule,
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
  controllers: [AuthController],
  providers: [
    AuthService,
    CustomerAuthService,
    GoogleTokenVerifierService,
    OtpSenderService,
    JwtStrategy,
    AdminLogService,
  ],
  exports: [AuthService, JwtModule, AdminLogService],
})
export class AuthModule {}
