/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return, @typescript-eslint/require-await */
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import { AuthService } from './auth.service';

describe('AuthService profil pelanggan', () => {
  let service: AuthService;
  let prisma: any;
  let currentUser: any;

  const baseUser = {
    id: 'user-1',
    name: 'Budi Santoso',
    email: 'budi@example.com',
    role: UserRole.CUSTOMER,
    phone: '+6281234567890',
    phoneVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
    googleSub: null as string | null,
    avatarUrl: null as string | null,
    isActive: true,
    passwordHash: null as string | null,
    staffRole: null,
    staffShopId: null,
    ownedShop: null,
    staffShop: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeEach(async () => {
    currentUser = { ...baseUser, passwordHash: await bcrypt.hash('Password123!', 10) };
    prisma = {
      user: {
        findUnique: jest.fn(async () => currentUser),
        findFirst: jest.fn(async () => null),
        update: jest.fn(async ({ data }: any) => {
          currentUser = { ...currentUser, ...data };
          return currentUser;
        }),
      },
    };
    const cloudinaryEnv: Record<string, string> = {
      CLOUDINARY_CLOUD_NAME: 'demo-cloud',
      CLOUDINARY_API_KEY: '123456789012345',
      CLOUDINARY_API_SECRET: 'test-secret',
    };
    service = new AuthService(
      prisma,
      { signAsync: jest.fn(async () => 'jwt') } as any,
      { record: jest.fn(async () => undefined) } as any,
      { get: (key: string) => cloudinaryEnv[key] } as any,
    );
  });

  it('mengubah nama dan nomor HP pelanggan', async () => {
    const result: any = await service.updateCustomerProfile('user-1', {
      name: 'Budi Baru',
      phone: '+628999999999',
    });
    expect(result.name).toBe('Budi Baru');
    expect(result.phone).toBe('+628999999999');
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { name: 'Budi Baru', phone: '+628999999999' },
    });
  });

  it('menolak nomor HP yang sudah tertaut akun lain (409)', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'user-2' });
    await expect(
      service.updateCustomerProfile('user-1', { phone: '+628111111111' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('menolak ganti nomor HP untuk akun Google (wajib OTP)', async () => {
    currentUser = { ...currentUser, googleSub: 'google-sub-1' };
    await expect(
      service.updateCustomerProfile('user-1', { phone: '+628111111111' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('menolak ubah profil untuk role selain CUSTOMER (403)', async () => {
    currentUser = { ...currentUser, role: UserRole.OWNER };
    await expect(
      service.updateCustomerProfile('user-1', { name: 'Nama Baru' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('mengganti password bila password lama benar', async () => {
    const result = await service.changeCustomerPassword('user-1', {
      currentPassword: 'Password123!',
      newPassword: 'PasswordBaru123!',
    });
    expect(result.message).toContain('berhasil');
    expect(await bcrypt.compare('PasswordBaru123!', currentUser.passwordHash)).toBe(true);
  });

  it('menolak password lama yang salah', async () => {
    await expect(
      service.changeCustomerPassword('user-1', {
        currentPassword: 'salah-password',
        newPassword: 'PasswordBaru123!',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('menolak password baru yang sama dengan password lama', async () => {
    await expect(
      service.changeCustomerPassword('user-1', {
        currentPassword: 'Password123!',
        newPassword: 'Password123!',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('membuat signature upload avatar Cloudinary yang benar', async () => {
    const signed: any = await service.signCustomerAvatarUpload('user-1');
    expect(signed.cloudName).toBe('demo-cloud');
    expect(signed.folder).toBe('ratis/avatars');
    const expected = createHash('sha1')
      .update(`folder=ratis/avatars&timestamp=${signed.timestamp}test-secret`)
      .digest('hex');
    expect(signed.signature).toBe(expected);
  });

  it('menolak sign avatar bila Cloudinary belum dikonfigurasi (503)', async () => {
    const envKeys = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];
    const previous = envKeys.map((key) => process.env[key]);
    envKeys.forEach((key) => {
      process.env[key] = '';
    });
    try {
      const unconfigured = new AuthService(
        prisma,
        { signAsync: jest.fn(async () => 'jwt') } as any,
        { record: jest.fn(async () => undefined) } as any,
        { get: () => undefined } as any,
      );
      await expect(unconfigured.signCustomerAvatarUpload('user-1')).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    } finally {
      envKeys.forEach((key, index) => {
        if (previous[index] === undefined) delete process.env[key];
        else process.env[key] = previous[index];
      });
    }
  });

  it('menyimpan URL avatar Cloudinary milik sendiri', async () => {
    const url = 'https://res.cloudinary.com/demo-cloud/image/upload/v1/ratis/avatars/abc.jpg';
    const result: any = await service.updateCustomerAvatar('user-1', { avatarUrl: url });
    expect(result.avatarUrl).toBe(url);
  });

  it('menolak URL avatar dari luar Cloudinary cloud sendiri', async () => {
    await expect(
      service.updateCustomerAvatar('user-1', {
        avatarUrl: 'https://res.cloudinary.com/cloud-lain/image/upload/v1/abc.jpg',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.updateCustomerAvatar('user-1', {
        avatarUrl: 'https://example.com/foto.jpg',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('menghapus avatar (null) kembali ke foto bawaan', async () => {
    currentUser = { ...currentUser, avatarUrl: 'https://res.cloudinary.com/demo-cloud/x.jpg' };
    const result: any = await service.updateCustomerAvatar('user-1', { avatarUrl: null });
    expect(result.avatarUrl).toBeNull();
  });

  it('menolak ganti password untuk akun Google-only', async () => {
    currentUser = { ...currentUser, passwordHash: null, googleSub: 'google-sub-1' };
    await expect(
      service.changeCustomerPassword('user-1', {
        currentPassword: 'apa-saja-123',
        newPassword: 'PasswordBaru123!',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
