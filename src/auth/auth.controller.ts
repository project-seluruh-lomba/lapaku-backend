import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { basename } from 'path';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { CustomerAuthService } from './customer-auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterOwnerDto } from './dto/register.dto';
import {
  ChangeCustomerPasswordDto,
  UpdateCustomerAvatarDto,
  UpdateCustomerProfileDto,
} from './dto/update-customer-profile.dto';
import {
  CreateCustomerAddressDto,
  UpdateCustomerAddressDto,
} from './dto/customer-address.dto';
import {
  GoogleLoginDto,
  RegisterCustomerEmailDto,
  RegisterCustomerGoogleDto,
  RequestPhoneOtpDto,
  ResendCustomerOtpDto,
  VerifyCustomerOtpDto,
  VerifyPhoneOtpDto,
} from './dto/customer-auth.dto';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { OwnerService } from '../owner/owner.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private auth: AuthService,
    private customerAuth: CustomerAuthService,
    private owner: OwnerService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('register-owner/request-otp')
  requestOwnerRegisterOtp(@Body() dto: RequestPhoneOtpDto) {
    return this.owner.requestRegistrationOtp(dto.phone);
  }

  @Public()
  // Cukup longgar untuk unggah beberapa foto produk/toko sekaligus (owner
  // mengunggah 1 foto utama + beberapa galeri dalam satu sesi form).
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('register-owner/photo/sign')
  signOwnerShopPhoto() {
    return this.owner.signShopPhotoUpload();
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('register-owner')
  @UseInterceptors(
    FileInterceptor('photo', {
      // Di Vercel (serverless) filesystem deployment read-only; hanya /tmp yang bisa ditulis.
      dest: process.env.VERCEL ? '/tmp/uploads' : 'uploads',
      limits: { fileSize: 2 * 1024 * 1024 },
      fileFilter: (_req, file, callback) => {
        const ok =
          file.mimetype === 'image/jpeg' || file.mimetype === 'image/png';
        callback(
          ok
            ? null
            : new BadRequestException('Foto harus berupa JPG atau PNG.'),
          ok,
        );
      },
    }),
  )
  register(
    @Req() req: Request & { file?: any },
    @Body() dto: RegisterOwnerDto,
  ) {
    const file = req.file;
    const photoUrl = file ? basename(file.path) : dto.photoUrl;
    return this.owner.register({ ...dto, photoUrl });
  }

  // ------------------------------------------------------- pelanggan (CUSTOMER)

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('customer/register/email/start')
  startCustomerEmailRegistration(@Body() dto: RegisterCustomerEmailDto) {
    return this.customerAuth.startEmailRegistration(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('customer/register/google/start')
  startCustomerGoogleRegistration(@Body() dto: RegisterCustomerGoogleDto) {
    return this.customerAuth.startGoogleRegistration(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('customer/register/resend-otp')
  resendCustomerOtp(@Body() dto: ResendCustomerOtpDto) {
    return this.customerAuth.resendOtp(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('customer/register/verify-otp')
  verifyCustomerOtp(@Body() dto: VerifyCustomerOtpDto) {
    return this.customerAuth.verifyOtpAndRegister(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('customer/login')
  @HttpCode(200)
  customerLogin(@Body() dto: LoginDto) {
    return this.customerAuth.loginCustomer(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('customer/google/login')
  @HttpCode(200)
  customerGoogleLogin(@Body() dto: GoogleLoginDto) {
    return this.customerAuth.googleLogin(dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch('me')
  updateMyProfile(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateCustomerProfileDto,
  ) {
    return this.auth.updateCustomerProfile(user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('me/avatar/sign')
  signMyAvatar(@CurrentUser() user: AuthUser) {
    return this.auth.signCustomerAvatarUpload(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch('me/avatar')
  updateMyAvatar(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateCustomerAvatarDto,
  ) {
    return this.auth.updateCustomerAvatar(user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch('me/password')
  changeMyPassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangeCustomerPasswordDto,
  ) {
    return this.auth.changeCustomerPassword(user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('me/phone/request-otp')
  requestMyPhoneOtp(
    @CurrentUser() user: AuthUser,
    @Body() dto: RequestPhoneOtpDto,
  ) {
    return this.customerAuth.requestMyPhoneOtp(user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('me/phone/verify-otp')
  verifyMyPhoneOtp(
    @CurrentUser() user: AuthUser,
    @Body() dto: VerifyPhoneOtpDto,
  ) {
    return this.customerAuth.verifyMyPhoneOtp(user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me/addresses')
  listMyAddresses(@CurrentUser() user: AuthUser) {
    return this.auth.listCustomerAddresses(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('me/addresses')
  createMyAddress(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCustomerAddressDto,
  ) {
    return this.auth.createCustomerAddress(user.id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch('me/addresses/:id')
  updateMyAddress(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerAddressDto,
  ) {
    return this.auth.updateCustomerAddress(user.id, id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Delete('me/addresses/:id')
  deleteMyAddress(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.auth.deleteCustomerAddress(user.id, id);
  }
}
