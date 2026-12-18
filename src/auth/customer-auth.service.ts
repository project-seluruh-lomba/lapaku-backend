import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import {
  GoogleLoginDto,
  RegisterCustomerEmailDto,
  RegisterCustomerGoogleDto,
  RequestPhoneOtpDto,
  ResendCustomerOtpDto,
  VerifyCustomerOtpDto,
  VerifyPhoneOtpDto,
} from './dto/customer-auth.dto';
import { GoogleTokenVerifierService } from './services/google-token-verifier.service';
import { OtpSenderService } from './services/otp-sender.service';

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;

type PendingInput = {
  name: string;
  email: string;
  phone: string;
  passwordHash: string | null;
  googleSub: string | null;
  avatarUrl: string | null;
  method: 'email' | 'google';
};

/**
 * Autentikasi pelanggan (role CUSTOMER) — alur ketat:
 * - Register email/Google TIDAK membuat akun User. Data pendaftaran ditahan di
 *   PendingCustomerRegistration sampai OTP HP terverifikasi.
 * - Login Google hanya untuk akun yang sudah register via Google; akun Google
 *   yang belum terdaftar DITOLAK (tidak dibuatkan akun diam-diam). Pengecualian:
 *   bila email terverifikasi Google sama persis dengan akun CUSTOMER
 *   email/password yang ada, `googleSub` ditautkan (linking) ke akun itu.
 */
@Injectable()
export class CustomerAuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
    private otpSender: OtpSenderService,
    private googleVerifier: GoogleTokenVerifierService,
  ) {}

  // ---------------------------------------------------------------- register

  async startEmailRegistration(dto: RegisterCustomerEmailDto) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Konfirmasi password tidak sama.');
    }
    const phone = this.normalizePhoneOrThrow(dto.phone);
    const passwordHash = await bcrypt.hash(dto.password, 10);
    return this.startRegistration({
      name: dto.name.trim(),
      email: dto.email.trim().toLowerCase(),
      phone,
      passwordHash,
      googleSub: null,
      avatarUrl: null,
      method: 'email',
    });
  }

  async startGoogleRegistration(dto: RegisterCustomerGoogleDto) {
    const profile = await this.resolveGoogleProfile(dto);
    const phone = this.normalizePhoneOrThrow(dto.phone);
    return this.startRegistration({
      name: profile.name,
      email: profile.email,
      phone,
      passwordHash: null,
      googleSub: profile.sub,
      avatarUrl: profile.picture ?? null,
      method: 'google',
    });
  }

  private async startRegistration(input: PendingInput) {
    await this.assertCanRegister(input);

    const code = this.generateOtpCode();
    // Kirim dulu; baris pending hanya ditulis setelah OTP berhasil terkirim,
    // sehingga pengiriman gagal tidak menghancurkan sesi lama / membuat sampah.
    const sendResult = await this.otpSender.sendWhatsAppOtp(input.phone, code);

    const now = new Date();
    const fields = {
      name: input.name,
      email: input.email,
      phone: input.phone,
      passwordHash: input.passwordHash,
      googleSub: input.googleSub,
      avatarUrl: input.avatarUrl,
      otpHash: this.hashOtp(input.phone, code),
      otpExpiresAt: new Date(now.getTime() + OTP_TTL_MS),
      otpAttempts: 0,
      otpLastSentAt: now,
    };

    let pendingId: string;
    try {
      const existing = await this.prisma.pendingCustomerRegistration.findFirst({
        where: {
          OR: [
            { email: input.email },
            ...(input.googleSub ? [{ googleSub: input.googleSub }] : []),
          ],
        },
        select: { id: true },
      });
      if (existing) {
        const updated = await this.prisma.pendingCustomerRegistration.update({
          where: { id: existing.id },
          data: fields,
          select: { id: true },
        });
        pendingId = updated.id;
      } else {
        const created = await this.prisma.pendingCustomerRegistration.create({
          data: fields,
          select: { id: true },
        });
        pendingId = created.id;
      }
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Sesi pendaftaran untuk email/nomor ini sedang berjalan. Coba lagi sebentar.',
        );
      }
      throw error;
    }

    return {
      pendingId,
      method: input.method,
      phoneMasked: this.maskPhone(input.phone),
      expiresAt: fields.otpExpiresAt.toISOString(),
      expiresInSeconds: OTP_TTL_MS / 1000,
      resendAfterSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
      ...(sendResult.devOtp ? { devOtp: sendResult.devOtp } : {}),
    };
  }

  private async assertCanRegister(input: PendingInput) {
    if (input.googleSub) {
      const bySub = await this.prisma.user.findUnique({
        where: { googleSub: input.googleSub },
        select: { id: true },
      });
      if (bySub) {
        throw new ConflictException(
          'Akun Google ini sudah terdaftar. Silakan login dengan Google.',
        );
      }
    }

    const byEmail = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true, googleSub: true, role: true },
    });
    if (byEmail) {
      if (input.method === 'google' && !byEmail.googleSub) {
        throw new ConflictException(
          'Email ini sudah terdaftar dengan email/password. Silakan login — akun Google dengan email yang sama akan ditautkan otomatis.',
        );
      }
      if (byEmail.googleSub) {
        throw new ConflictException(
          'Email ini sudah terdaftar dengan Google. Silakan login dengan Google.',
        );
      }
      throw new ConflictException('Email ini sudah terdaftar. Silakan login.');
    }

    const byPhone = await this.prisma.user.findFirst({
      where: { phone: input.phone },
      select: { id: true },
    });
    if (byPhone) {
      throw new ConflictException(
        'Nomor HP ini sudah terdaftar. Silakan login.',
      );
    }
  }

  // --------------------------------------------------------------------- OTP

  async resendOtp(dto: ResendCustomerOtpDto) {
    const pending = await this.prisma.pendingCustomerRegistration.findUnique({
      where: { id: dto.pendingId },
    });
    if (!pending) {
      throw new BadRequestException(
        'Sesi pendaftaran tidak ditemukan atau sudah kedaluwarsa. Silakan daftar ulang.',
      );
    }

    const waitMs =
      OTP_RESEND_COOLDOWN_MS - (Date.now() - pending.otpLastSentAt.getTime());
    if (waitMs > 0) {
      throw new HttpException(
        {
          message: `Tunggu ${Math.ceil(waitMs / 1000)} detik sebelum kirim ulang kode.`,
          code: 'OTP_RESEND_COOLDOWN',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = this.generateOtpCode();
    const sendResult = await this.otpSender.sendWhatsAppOtp(
      pending.phone,
      code,
    );

    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
    await this.prisma.pendingCustomerRegistration.update({
      where: { id: pending.id },
      data: {
        otpHash: this.hashOtp(pending.phone, code),
        otpExpiresAt: expiresAt,
        otpAttempts: 0,
        otpLastSentAt: now,
      },
    });

    return {
      pendingId: pending.id,
      phoneMasked: this.maskPhone(pending.phone),
      expiresAt: expiresAt.toISOString(),
      expiresInSeconds: OTP_TTL_MS / 1000,
      resendAfterSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
      ...(sendResult.devOtp ? { devOtp: sendResult.devOtp } : {}),
    };
  }

  async verifyOtpAndRegister(dto: VerifyCustomerOtpDto) {
    const pending = await this.prisma.pendingCustomerRegistration.findUnique({
      where: { id: dto.pendingId },
    });
    if (!pending) {
      throw new BadRequestException(
        'Sesi pendaftaran tidak ditemukan atau sudah kedaluwarsa. Silakan daftar ulang.',
      );
    }
    if (pending.otpExpiresAt.getTime() <= Date.now()) {
      await this.prisma.pendingCustomerRegistration
        .delete({ where: { id: pending.id } })
        .catch(() => undefined);
      throw new BadRequestException(
        'Kode OTP kedaluwarsa. Kirim kode baru atau daftar ulang.',
      );
    }
    if (pending.otpAttempts >= OTP_MAX_ATTEMPTS) {
      throw new HttpException(
        {
          message:
            'Percobaan OTP terlalu banyak. Kirim kode baru untuk melanjutkan.',
          code: 'OTP_ATTEMPTS_EXHAUSTED',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (!this.otpMatches(pending.phone, dto.code, pending.otpHash)) {
      const attempts = pending.otpAttempts + 1;
      await this.prisma.pendingCustomerRegistration.update({
        where: { id: pending.id },
        data: { otpAttempts: attempts },
      });
      const left = OTP_MAX_ATTEMPTS - attempts;
      throw new BadRequestException(
        left > 0
          ? `Kode OTP salah. Sisa percobaan: ${left}.`
          : 'Kode OTP salah dan percobaan habis. Kirim kode baru untuk melanjutkan.',
      );
    }

    // OTP benar — pemeriksaan ulang ketersediaan (akun bisa dibuat sesi lain
    // di antara start dan verify), lalu buat akun dalam satu transaksi.
    await this.assertCanRegister({
      name: pending.name,
      email: pending.email,
      phone: pending.phone,
      passwordHash: pending.passwordHash,
      googleSub: pending.googleSub,
      avatarUrl: pending.avatarUrl ?? null,
      method: pending.googleSub ? 'google' : 'email',
    });

    const now = new Date();
    let user: {
      id: string;
      name: string;
      email: string;
      role: UserRole;
      phone: string | null;
      phoneVerifiedAt: Date | null;
      googleSub: string | null;
      avatarUrl: string | null;
      isActive: boolean;
    };
    try {
      user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            name: pending.name,
            email: pending.email,
            passwordHash: pending.passwordHash,
            googleSub: pending.googleSub,
            avatarUrl: pending.avatarUrl ?? null,
            phone: pending.phone,
            phoneVerifiedAt: now,
            role: UserRole.CUSTOMER,
            isActive: true,
          },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            phone: true,
            phoneVerifiedAt: true,
            googleSub: true,
            avatarUrl: true,
            isActive: true,
          },
        });
        await tx.pendingCustomerRegistration.delete({
          where: { id: pending.id },
        });
        return created;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Email, nomor HP, atau akun Google ini sudah terdaftar.',
        );
      }
      throw error;
    }

    return this.issueCustomerSession(user);
  }

  // ------------------------------------------------- OTP nomor HP pasca-login

  private async requireActiveCustomerForPhoneOtp(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Sesi tidak valid');
    if (user.role !== UserRole.CUSTOMER) {
      throw new ForbiddenException(
        'Verifikasi nomor HP hanya untuk akun pelanggan',
      );
    }
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');
    return user;
  }

  /** Minta OTP untuk nomor HP baru akun yang sedang login (P19). */
  async requestMyPhoneOtp(userId: string, dto: RequestPhoneOtpDto) {
    await this.requireActiveCustomerForPhoneOtp(userId);
    const phone = this.normalizePhoneOrThrow(dto.phone);

    const other = await this.prisma.user.findFirst({
      where: { phone, NOT: { id: userId } },
      select: { id: true },
    });
    if (other) {
      throw new ConflictException('Nomor HP ini sudah dipakai akun lain.');
    }

    const existing = await this.prisma.phoneVerificationOtp.findUnique({
      where: { userId },
      select: { otpLastSentAt: true },
    });
    if (existing) {
      const waitMs =
        OTP_RESEND_COOLDOWN_MS - (Date.now() - existing.otpLastSentAt.getTime());
      if (waitMs > 0) {
        throw new HttpException(
          {
            message: `Tunggu ${Math.ceil(waitMs / 1000)} detik sebelum kirim ulang kode.`,
            code: 'OTP_RESEND_COOLDOWN',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const code = this.generateOtpCode();
    // Kirim dulu seperti registrasi: gagal kirim tidak menulis tantangan baru.
    const sendResult = await this.otpSender.sendWhatsAppOtp(phone, code);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
    const fields = {
      phone,
      otpHash: this.hashOtp(phone, code),
      otpExpiresAt: expiresAt,
      otpAttempts: 0,
      otpLastSentAt: now,
    };
    await this.prisma.phoneVerificationOtp.upsert({
      where: { userId },
      create: { userId, ...fields },
      update: fields,
    });

    return {
      phone,
      phoneMasked: this.maskPhone(phone),
      expiresAt: expiresAt.toISOString(),
      expiresInSeconds: OTP_TTL_MS / 1000,
      resendAfterSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
      ...(sendResult.devOtp ? { devOtp: sendResult.devOtp } : {}),
    };
  }

  /** Verifikasi kode OTP: menyimpan nomor + phoneVerifiedAt ke akun (P19). */
  async verifyMyPhoneOtp(userId: string, dto: VerifyPhoneOtpDto) {
    const user = await this.requireActiveCustomerForPhoneOtp(userId);
    const phone = this.normalizePhoneOrThrow(dto.phone);

    const challenge = await this.prisma.phoneVerificationOtp.findUnique({
      where: { userId },
    });
    if (!challenge) {
      throw new BadRequestException(
        'Minta kode OTP terlebih dahulu untuk nomor HP ini.',
      );
    }
    if (challenge.phone !== phone) {
      throw new BadRequestException(
        'Nomor HP tidak sama dengan nomor yang diminta kode OTP.',
      );
    }
    if (challenge.otpExpiresAt.getTime() <= Date.now()) {
      await this.prisma.phoneVerificationOtp
        .delete({ where: { id: challenge.id } })
        .catch(() => undefined);
      throw new BadRequestException(
        'Kode OTP kedaluwarsa. Kirim kode baru untuk melanjutkan.',
      );
    }
    if (challenge.otpAttempts >= OTP_MAX_ATTEMPTS) {
      throw new HttpException(
        {
          message:
            'Percobaan OTP terlalu banyak. Kirim kode baru untuk melanjutkan.',
          code: 'OTP_ATTEMPTS_EXHAUSTED',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!this.otpMatches(phone, dto.code, challenge.otpHash)) {
      const attempts = challenge.otpAttempts + 1;
      await this.prisma.phoneVerificationOtp.update({
        where: { id: challenge.id },
        data: { otpAttempts: attempts },
      });
      const left = OTP_MAX_ATTEMPTS - attempts;
      throw new BadRequestException(
        left > 0
          ? `Kode OTP salah. Sisa percobaan: ${left}.`
          : 'Kode OTP salah dan percobaan habis. Kirim kode baru untuk melanjutkan.',
      );
    }

    const other = await this.prisma.user.findFirst({
      where: { phone, NOT: { id: userId } },
      select: { id: true },
    });
    if (other) {
      throw new ConflictException('Nomor HP ini sudah dipakai akun lain.');
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.user.update({
        where: { id: userId },
        data: { phone, phoneVerifiedAt: now },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          phoneVerifiedAt: true,
        },
      });
      await tx.phoneVerificationOtp.delete({ where: { id: challenge.id } });
      return saved;
    });

    return {
      ...updated,
      authProvider: user.googleSub ? ('google' as const) : ('email' as const),
    };
  }

  // ------------------------------------------------------------------- login

  async loginCustomer(dto: LoginDto) {
    const invalid = new UnauthorizedException('Email atau password salah');
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    if (!user || !user.passwordHash) throw invalid;
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw invalid;
    if (user.role !== UserRole.CUSTOMER) {
      throw new ForbiddenException('Akun ini bukan akun pelanggan.');
    }
    if (!user.isActive) {
      throw new ForbiddenException('Akun dinonaktifkan.');
    }
    return this.issueCustomerSession(user);
  }

  async googleLogin(dto: GoogleLoginDto) {
    const profile = await this.resolveGoogleProfile(dto);

    let user = await this.prisma.user.findUnique({
      where: { googleSub: profile.sub },
    });

    if (!user) {
      const byEmail = await this.prisma.user.findUnique({
        where: { email: profile.email },
      });
      if (byEmail && byEmail.role === UserRole.CUSTOMER && !byEmail.googleSub) {
        // Linking akun: `resolveGoogleProfile` hanya mengembalikan profil
        // bila `email_verified` dari Google true, dan lookup di atas memakai
        // email yang sama persis, jadi kepemilikan email sudah terbukti oleh Google.
        // Akun nonaktif tidak ditautkan dan login tetap ditolak.
        if (!byEmail.isActive) {
          throw new ForbiddenException('Akun dinonaktifkan.');
        }
        user = await this.prisma.user.update({
          where: { id: byEmail.id },
          data: { googleSub: profile.sub },
        });
      } else if (byEmail) {
        throw new HttpException(
          {
            message:
              'Email ini sudah terdaftar di Ratis. Silakan login melalui halaman masuk role yang sesuai.',
            code: 'GOOGLE_EMAIL_REGISTERED_OTHER_ROLE',
          },
          HttpStatus.FORBIDDEN,
        );
      } else {
        // Inti aturan: akun Google yang belum pernah register ditolak,
        // TIDAK dibuatkan akun pelanggan diam-diam.
        throw new HttpException(
          {
            message:
              'Akun Google ini belum terdaftar. Silakan daftar terlebih dahulu.',
            code: 'GOOGLE_NOT_REGISTERED',
          },
          HttpStatus.FORBIDDEN,
        );
      }
    }

    if (user.role !== UserRole.CUSTOMER) {
      throw new ForbiddenException('Akun ini bukan akun pelanggan.');
    }
    if (!user.isActive) {
      throw new ForbiddenException('Akun dinonaktifkan.');
    }
    // Avatar tersimpan diutamakan (mis. hasil unggah sendiri). Bila belum ada
    // atau masih URL foto Google lama, pakai foto Google sesi ini dan simpan
    // supaya tetap tampil di GET /auth/me maupun perangkat lain.
    let avatarUrl = user.avatarUrl;
    const storedIsGooglePhoto = Boolean(avatarUrl?.includes('googleusercontent.com'));
    if (profile.picture && (!avatarUrl || storedIsGooglePhoto)) {
      avatarUrl = profile.picture;
      await this.prisma.user.update({
        where: { id: user.id },
        data: { avatarUrl },
      });
    }
    return this.issueCustomerSession({ ...user, avatarUrl: avatarUrl ?? null });
  }

  // ----------------------------------------------------------------- helpers

  /** Terima authorization code (popup code client) atau ID token (tombol resmi GIS). */
  private async resolveGoogleProfile(dto: { idToken?: string; code?: string }) {
    if (dto.code) {
      return this.googleVerifier.exchangeCodeForProfile(dto.code);
    }
    if (dto.idToken) {
      return this.googleVerifier.verifyIdToken(dto.idToken);
    }
    throw new BadRequestException('Token/kode Google wajib diisi.');
  }

  private async issueCustomerSession(user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    phone: string | null;
    phoneVerifiedAt: Date | null;
    googleSub: string | null;
    avatarUrl: string | null;
    isActive: boolean;
  }) {
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      role: user.role,
    });
    return {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        phoneVerifiedAt: user.phoneVerifiedAt,
        avatarUrl: user.avatarUrl ?? null,
        isActive: user.isActive,
        authProvider: user.googleSub ? ('google' as const) : ('email' as const),
      },
    };
  }

  /** Normalisasi ke E.164: 08xx/8xx -> +628xx, 62xx -> +62xx, semua format lain +<digits>. */
  normalizePhone(raw: string): string | null {
    const stripped = raw.replace(/[\s().-]/g, '');
    let digits: string;
    if (stripped.startsWith('+')) {
      digits = stripped.slice(1);
    } else if (stripped.startsWith('62')) {
      digits = stripped;
    } else if (stripped.startsWith('0')) {
      digits = `62${stripped.slice(1)}`;
    } else if (stripped.startsWith('8')) {
      // Nomor lokal tanpa 0 di depan: 8xx -> +628xx.
      digits = `62${stripped}`;
    } else {
      digits = stripped;
    }
    if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
    return `+${digits}`;
  }

  private normalizePhoneOrThrow(raw: string): string {
    const phone = this.normalizePhone(raw);
    if (!phone) {
      throw new BadRequestException('Format nomor HP tidak valid.');
    }
    return phone;
  }

  maskPhone(phoneE164: string): string {
    if (phoneE164.length <= 8) return `${phoneE164.slice(0, 3)}••••`;
    return `${phoneE164.slice(0, 5)}••••${phoneE164.slice(-4)}`;
  }

  private generateOtpCode(): string {
    return String(randomInt(100000, 1000000));
  }

  private hashOtp(phone: string, code: string): string {
    const secret =
      this.config.get<string>('JWT_SECRET') ?? 'ratis-dev-secret-ganti';
    return createHmac('sha256', secret)
      .update(`${phone}:${code}`)
      .digest('hex');
  }

  private otpMatches(
    phone: string,
    code: string,
    expectedHash: string,
  ): boolean {
    const actual = Buffer.from(this.hashOtp(phone, code), 'hex');
    const expected = Buffer.from(expectedHash, 'hex');
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  }
}
