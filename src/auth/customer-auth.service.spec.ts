/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return, @typescript-eslint/require-await */
import { HttpException, HttpStatus } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CustomerAuthService } from './customer-auth.service';

describe('CustomerAuthService', () => {
  let service: CustomerAuthService;
  let prisma: any;
  let jwt: any;
  let otpSender: any;
  let googleVerifier: any;
  let capturedCode: string | undefined;
  let storedPending: any;
  let txUserCreate: jest.Mock;

  const customerRow = {
    id: 'user-1',
    name: 'Budi Santoso',
    email: 'budi@example.com',
    role: UserRole.CUSTOMER,
    phone: '+6281234567890',
    phoneVerifiedAt: new Date(),
    googleSub: null as string | null,
    isActive: true,
  };

  beforeEach(() => {
    capturedCode = undefined;
    storedPending = undefined;

    txUserCreate = jest.fn(async () => ({ ...customerRow }));
    const tx = {
      user: {
        create: txUserCreate,
      },
      pendingCustomerRegistration: { delete: jest.fn(async () => ({})) },
    };

    prisma = {
      user: {
        findUnique: jest.fn(async () => null),
        findFirst: jest.fn(async () => null),
        create: jest.fn(async () => ({ ...customerRow })),
        update: jest.fn(async ({ data }: any) => ({
          ...customerRow,
          avatarUrl: null,
          ...data,
        })),
      },
      pendingCustomerRegistration: {
        findFirst: jest.fn(async () => null),
        findUnique: jest.fn(async () => storedPending),
        create: jest.fn(async ({ data }: any) => {
          storedPending = { id: 'pending-1', ...data };
          return { id: 'pending-1' };
        }),
        update: jest.fn(async ({ data }: any) => {
          storedPending = { ...storedPending, ...data };
          return storedPending;
        }),
        delete: jest.fn(async () => ({})),
      },
      $transaction: jest.fn(async (cb: any) => cb(tx)),
    };

    jwt = { signAsync: jest.fn(async () => 'jwt-token') };
    otpSender = {
      sendWhatsAppOtp: jest.fn(async (_phone: string, code: string) => {
        capturedCode = code;
        return { deliveredVia: 'dev', devOtp: code };
      }),
    };
    googleVerifier = {
      verifyIdToken: jest.fn(),
      exchangeCodeForProfile: jest.fn(),
    };

    const config = {
      get: (key: string) => (key === 'JWT_SECRET' ? 'test-secret' : undefined),
    };

    service = new CustomerAuthService(
      prisma,
      jwt,
      config as any,
      otpSender,
      googleVerifier,
    );
  });

  describe('normalizePhone', () => {
    it('mengubah 08xx menjadi E.164 +62', () => {
      expect(service.normalizePhone('0812-3456-7890')).toBe('+6281234567890');
    });

    it('mengubah nomor lokal 8xx tanpa 0 menjadi +628xx', () => {
      expect(service.normalizePhone('81234567890')).toBe('+6281234567890');
      expect(service.normalizePhone('8 1234 5678 90')).toBe('+6281234567890');
    });

    it('mempertahankan format +62 dan 62', () => {
      expect(service.normalizePhone('+62 812 3456 7890')).toBe(
        '+6281234567890',
      );
      expect(service.normalizePhone('6281234567890')).toBe('+6281234567890');
    });

    it('menolak nomor tidak valid', () => {
      expect(service.normalizePhone('08')).toBeNull();
      expect(service.normalizePhone('abc')).toBeNull();
    });
  });

  describe('register email + OTP', () => {
    it('start menyimpan pending (bukan User) lalu verify membuat akun CUSTOMER', async () => {
      const started = await service.startEmailRegistration({
        name: 'Budi Santoso',
        email: 'Budi@Example.com',
        phone: '081234567890',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      });

      expect(started.pendingId).toBe('pending-1');
      expect(started.method).toBe('email');
      expect(capturedCode).toMatch(/^\d{6}$/);
      // Akun belum dibuat sebelum OTP benar.
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(storedPending.otpHash).not.toBe(capturedCode);

      const session = await service.verifyOtpAndRegister({
        pendingId: 'pending-1',
        code: capturedCode!,
      });

      expect(session.accessToken).toBe('jwt-token');
      expect(session.user.role).toBe(UserRole.CUSTOMER);
      expect(session.user.authProvider).toBe('email');
      expect(session.user.phone).toBe('+6281234567890');
      expect(txUserCreate).toHaveBeenCalled();
    });

    it('OTP salah menambah attempts dan menolak', async () => {
      await service.startEmailRegistration({
        name: 'Budi Santoso',
        email: 'budi@example.com',
        phone: '+6281234567890',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      });

      await expect(
        service.verifyOtpAndRegister({
          pendingId: 'pending-1',
          code: '000000',
        }),
      ).rejects.toThrow(/Sisa percobaan: 4/);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('resend saat cooldown ditolak 429', async () => {
      await service.startEmailRegistration({
        name: 'Budi Santoso',
        email: 'budi@example.com',
        phone: '+6281234567890',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      });

      const error = await service
        .resendOtp({ pendingId: 'pending-1' })
        .catch((e) => e);
      expect(error).toBeInstanceOf(HttpException);
      expect(error.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    });
  });

  describe('register Google', () => {
    it('menolak start bila akun Google sudah terdaftar', async () => {
      googleVerifier.verifyIdToken.mockResolvedValue({
        sub: 'google-sub-1',
        email: 'budi@example.com',
        name: 'Budi Santoso',
        emailVerified: true,
      });
      prisma.user.findUnique.mockResolvedValue({ id: 'user-existing' });

      await expect(
        service.startGoogleRegistration({
          idToken: 'token-google-valid',
          phone: '+6281234567890',
        }),
      ).rejects.toThrow(/sudah terdaftar/i);
      expect(otpSender.sendWhatsAppOtp).not.toHaveBeenCalled();
    });
  });

  describe('login Google', () => {
    beforeEach(() => {
      googleVerifier.verifyIdToken.mockResolvedValue({
        sub: 'google-sub-1',
        email: 'budi@example.com',
        name: 'Budi Santoso',
        emailVerified: true,
      });
    });

    it('menolak akun Google yang belum pernah register (GOOGLE_NOT_REGISTERED)', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const error = await service
        .googleLogin({ idToken: 'token-google-valid' })
        .catch((e) => e);
      expect(error).toBeInstanceOf(HttpException);
      expect(error.getStatus()).toBe(HttpStatus.FORBIDDEN);
      expect(error.getResponse()).toMatchObject({
        code: 'GOOGLE_NOT_REGISTERED',
      });
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('menautkan googleSub ke akun password CUSTOMER aktif lalu login berhasil', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(null) // by googleSub
        .mockResolvedValueOnce({
          ...customerRow,
          id: 'user-2',
          googleSub: null,
        });
      prisma.user.update.mockResolvedValue({
        ...customerRow,
        id: 'user-2',
        googleSub: 'google-sub-1',
        avatarUrl: null,
      });

      const session = await service.googleLogin({
        idToken: 'token-google-valid',
      });

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-2' },
        data: { googleSub: 'google-sub-1' },
      });
      expect(session.accessToken).toBe('jwt-token');
      expect(session.user.id).toBe('user-2');
      expect(session.user.authProvider).toBe('google');
    });

    it('tidak menautkan akun password yang nonaktif', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(null) // by googleSub
        .mockResolvedValueOnce({
          ...customerRow,
          googleSub: null,
          isActive: false,
        });

      await expect(
        service.googleLogin({ idToken: 'token-google-valid' }),
      ).rejects.toThrow(/dinonaktifkan/i);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('menolak bila email sudah tertaut ke akun Google lain', async () => {
      prisma.user.findUnique
        .mockResolvedValueOnce(null) // by googleSub
        .mockResolvedValueOnce({
          ...customerRow,
          googleSub: 'google-sub-lain',
        });

      const error = await service
        .googleLogin({ idToken: 'token-google-valid' })
        .catch((e) => e);
      expect(error.getResponse()).toMatchObject({
        code: 'GOOGLE_EMAIL_REGISTERED_OTHER_ROLE',
      });
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });

    it('login dengan authorization code menukar kode di server', async () => {
      googleVerifier.exchangeCodeForProfile.mockResolvedValue({
        sub: 'google-sub-1',
        email: 'budi@example.com',
        name: 'Budi Santoso',
        emailVerified: true,
      });
      prisma.user.findUnique.mockResolvedValue({
        ...customerRow,
        googleSub: 'google-sub-1',
      });

      const session = await service.googleLogin({ code: 'auth-code-123' });
      expect(googleVerifier.exchangeCodeForProfile).toHaveBeenCalledWith(
        'auth-code-123',
      );
      expect(session.user.authProvider).toBe('google');
    });

    it('berhasil bila akun Google sudah register sebelumnya', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...customerRow,
        googleSub: 'google-sub-1',
      });

      const session = await service.googleLogin({
        idToken: 'token-google-valid',
      });
      expect(session.user.authProvider).toBe('google');
      expect(session.accessToken).toBe('jwt-token');
    });
  });
});
