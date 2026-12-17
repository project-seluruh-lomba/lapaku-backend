import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { Prisma, ShopStatus, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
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

const AVATAR_FOLDER = 'ratis/avatars';
import { AdminLogService } from '../common/services/admin-log.service';
import { slugify } from '../common/utils/helpers';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private adminLog: AdminLogService,
    private config?: ConfigService,
  ) {}

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { ownedShop: true, staffShop: true },
    });
    const invalid = new UnauthorizedException('Email atau password salah');
    if (!user || !user.passwordHash) throw invalid;
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw invalid;
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');

    if (user.role === UserRole.STAFF) {
      if (!user.staffShopId || !user.staffShop) {
        throw new ForbiddenException('Akun staf belum terhubung ke toko');
      }
    } else if (user.role !== UserRole.OWNER && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Role ini belum didukung untuk login web');
    }

    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      role: user.role,
    });
    if (user.role === UserRole.ADMIN) {
      await this.adminLog
        .record({
          adminId: user.id,
          action: 'LOGIN',
          targetType: 'USER',
          targetId: user.id,
        })
        .catch(() => undefined);
    }
    if (user.role === UserRole.STAFF) {
      await this.prisma.user
        .update({
          where: { id: user.id },
          data: { staffLastActive: new Date() },
        })
        .catch(() => undefined);
    }

    const shop =
      user.role === UserRole.OWNER
        ? user.ownedShop
        : user.role === UserRole.STAFF
          ? user.staffShop
          : null;

    return {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        isActive: user.isActive,
        ...(user.role === UserRole.STAFF ? { staffRole: user.staffRole } : {}),
      },
      ...(shop
        ? {
            shop: {
              id: shop.id,
              name: shop.name,
              slug: shop.slug,
              status: shop.status,
              statusReason: shop.statusReason,
            },
          }
        : {}),
    };
  }

  async register(dto: RegisterOwnerDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email sudah terdaftar');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const slug = await this.uniqueShopSlug(
      slugify(dto.shopName) || 'umkm-ratis',
    );

    let created: {
      user: { id: string; name: string; email: string; role: UserRole };
      shop: { id: string; name: string; slug: string; status: ShopStatus };
    };
    try {
      created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: dto.name.trim(),
            email,
            passwordHash,
            role: UserRole.OWNER,
            phone: dto.phone.trim(),
          },
          select: { id: true, name: true, email: true, role: true },
        });
        const shop = await tx.shop.create({
          data: {
            ownerId: user.id,
            name: dto.shopName.trim(),
            slug,
            description: dto.description.trim(),
            phone: dto.phone.trim(),
            email,
            address: dto.address.trim(),
            nib: dto.nib ?? null,
            photoUrl: dto.photoUrl?.trim() || null,
            status: ShopStatus.pending,
            statusHistories: {
              create: {
                fromStatus: null,
                toStatus: ShopStatus.pending,
                reason: 'Pendaftaran UMKM baru',
                changedById: null,
              },
            },
          },
          select: { id: true, name: true, slug: true, status: true },
        });
        return { user, shop };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email atau NIB sudah terdaftar');
      }
      throw error;
    }

    const accessToken = await this.jwt.signAsync({
      sub: created.user.id,
      role: created.user.role,
    });
    return { accessToken, user: created.user, shop: created.shop };
  }

  private async uniqueShopSlug(base: string) {
    let slug = base;
    let i = 2;
    for (;;) {
      const found = await this.prisma.shop.findUnique({ where: { slug } });
      if (!found) return slug;
      slug = `${base}-${i++}`;
    }
  }

  /**
   * Profil pelanggan (PRD P11): ubah nama dan nomor HP sendiri.
   * Email tetap read-only; perubahan tidak mengubah snapshot pesanan lama.
   * Akun Google: ganti nomor HP wajib lewat verifikasi OTP (P19), jadi
   * endpoint ini menolak perubahan nomor HP untuk akun Google.
   */
  async updateCustomerProfile(userId: string, dto: UpdateCustomerProfileDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Sesi tidak valid');
    if (user.role !== UserRole.CUSTOMER) {
      throw new ForbiddenException('Profil pelanggan hanya untuk akun pelanggan');
    }
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');

    const data: { name?: string; phone?: string } = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.phone !== undefined) {
      const phone = dto.phone.trim();
      if (user.googleSub && phone !== (user.phone ?? '')) {
        throw new BadRequestException(
          'Ganti nomor HP untuk akun Google wajib melalui verifikasi OTP',
        );
      }
      if (phone !== (user.phone ?? '')) {
        const owner = await this.prisma.user.findFirst({
          where: { phone, id: { not: userId } },
          select: { id: true },
        });
        if (owner) {
          throw new ConflictException('Nomor HP sudah tertaut akun lain');
        }
      }
      data.phone = phone;
    }

    if (Object.keys(data).length > 0) {
      await this.prisma.user.update({ where: { id: userId }, data });
    }
    return this.me(userId);
  }

  // ------------------------------------------------------------------
  // Alamat tersimpan pelanggan (PRD P13) — CRUD milik akun sendiri.
  // ------------------------------------------------------------------

  private async requireActiveCustomer(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Sesi tidak valid');
    if (user.role !== UserRole.CUSTOMER) {
      throw new ForbiddenException('Alamat tersimpan hanya untuk akun pelanggan');
    }
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');
    return user;
  }

  private composeAddressText(parts: {
    detail: string;
    kelurahan?: string | null;
    kecamatan?: string | null;
    city?: string | null;
    postalCode?: string | null;
  }): string {
    return [parts.detail, parts.kelurahan, parts.kecamatan, parts.city, parts.postalCode]
      .map((part) => (part ?? '').trim())
      .filter(Boolean)
      .join(', ');
  }

  async listCustomerAddresses(userId: string) {
    await this.requireActiveCustomer(userId);
    const rows = await this.prisma.customerAddress.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    return { data: rows };
  }

  async createCustomerAddress(userId: string, dto: CreateCustomerAddressDto) {
    await this.requireActiveCustomer(userId);
    return this.prisma.$transaction(async (tx) => {
      const count = await tx.customerAddress.count({ where: { userId } });
      const isDefault = dto.isDefault === true || count === 0;
      if (isDefault) {
        await tx.customerAddress.updateMany({
          where: { userId },
          data: { isDefault: false },
        });
      }
      const fields = {
        label: dto.label?.trim() || null,
        recipientName: dto.recipientName.trim(),
        phone: dto.phone.trim(),
        detail: dto.detail.trim(),
        kelurahan: dto.kelurahan?.trim() || null,
        kecamatan: dto.kecamatan?.trim() || null,
        city: dto.city?.trim() || null,
        postalCode: dto.postalCode?.trim() || null,
        note: dto.note?.trim() || null,
        lat: dto.lat?.trim() || null,
        lon: dto.lon?.trim() || null,
      };
      const created = await tx.customerAddress.create({
        data: {
          userId,
          ...fields,
          address: this.composeAddressText(fields),
          isDefault,
        },
      });
      return { data: created };
    });
  }

  async updateCustomerAddress(
    userId: string,
    addressId: string,
    dto: UpdateCustomerAddressDto,
  ) {
    await this.requireActiveCustomer(userId);
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.customerAddress.findFirst({
        where: { id: addressId, userId },
      });
      if (!existing) throw new NotFoundException('Alamat tidak ditemukan');
      if (dto.isDefault === true) {
        await tx.customerAddress.updateMany({
          where: { userId },
          data: { isDefault: false },
        });
      }
      const merged = {
        detail: dto.detail !== undefined ? dto.detail.trim() : existing.detail,
        kelurahan:
          dto.kelurahan !== undefined ? dto.kelurahan?.trim() || null : existing.kelurahan,
        kecamatan:
          dto.kecamatan !== undefined ? dto.kecamatan?.trim() || null : existing.kecamatan,
        city: dto.city !== undefined ? dto.city?.trim() || null : existing.city,
        postalCode:
          dto.postalCode !== undefined ? dto.postalCode?.trim() || null : existing.postalCode,
      };
      const updated = await tx.customerAddress.update({
        where: { id: existing.id },
        data: {
          label: dto.label !== undefined ? dto.label?.trim() || null : existing.label,
          recipientName: dto.recipientName?.trim() ?? existing.recipientName,
          phone: dto.phone?.trim() ?? existing.phone,
          ...merged,
          note: dto.note !== undefined ? dto.note?.trim() || null : existing.note,
          lat: dto.lat !== undefined ? dto.lat?.trim() || null : existing.lat,
          lon: dto.lon !== undefined ? dto.lon?.trim() || null : existing.lon,
          address: this.composeAddressText(merged),
          ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
        },
      });
      return { data: updated };
    });
  }

  async deleteCustomerAddress(userId: string, addressId: string) {
    await this.requireActiveCustomer(userId);
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.customerAddress.findFirst({
        where: { id: addressId, userId },
      });
      if (!existing) throw new NotFoundException('Alamat tidak ditemukan');
      await tx.customerAddress.delete({ where: { id: existing.id } });
      if (existing.isDefault) {
        const remaining = await tx.customerAddress.findFirst({
          where: { userId },
          orderBy: { createdAt: 'asc' },
        });
        if (remaining) {
          await tx.customerAddress.update({
            where: { id: remaining.id },
            data: { isDefault: true },
          });
        }
      }
      return { data: { id: existing.id, deleted: true } };
    });
  }

  /** Ganti password pelanggan (PRD P12). Akun Google-only tidak punya password lokal. */
  async changeCustomerPassword(userId: string, dto: ChangeCustomerPasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Sesi tidak valid');
    if (user.role !== UserRole.CUSTOMER) {
      throw new ForbiddenException('Profil pelanggan hanya untuk akun pelanggan');
    }
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');
    if (!user.passwordHash) {
      throw new BadRequestException(
        'Akun masuk via Google; tidak ada password lokal',
      );
    }
    const matches = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!matches) throw new BadRequestException('Password lama tidak sesuai');
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'Password baru harus berbeda dari password lama',
      );
    }
    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    return { message: 'Kata sandi berhasil diubah' };
  }

  private cloudinaryConfig() {
    const read = (key: string) =>
      (this.config?.get<string>(key) ?? process.env[key] ?? '').trim();
    const cloudName = read('CLOUDINARY_CLOUD_NAME');
    const apiKey = read('CLOUDINARY_API_KEY');
    const apiSecret = read('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) return null;
    return { cloudName, apiKey, apiSecret };
  }

  private async requireCustomer(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Sesi tidak valid');
    if (user.role !== UserRole.CUSTOMER) {
      throw new ForbiddenException('Profil pelanggan hanya untuk akun pelanggan');
    }
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');
    return user;
  }

  /**
   * Parameter signed upload foto profil ke Cloudinary (folder ratis/avatars).
   * Frontend mengunggah berkas langsung ke Cloudinary; secret hanya di backend.
   */
  async signCustomerAvatarUpload(userId: string) {
    await this.requireCustomer(userId);
    const cloudinary = this.cloudinaryConfig();
    if (!cloudinary) {
      throw new ServiceUnavailableException(
        'Upload foto profil belum dikonfigurasi (Cloudinary)',
      );
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHash('sha1')
      .update(`folder=${AVATAR_FOLDER}&timestamp=${timestamp}${cloudinary.apiSecret}`)
      .digest('hex');
    return {
      cloudName: cloudinary.cloudName,
      apiKey: cloudinary.apiKey,
      timestamp,
      signature,
      folder: AVATAR_FOLDER,
    };
  }

  /**
   * Simpan URL avatar hasil upload Cloudinary ke profil pelanggan.
   * avatarUrl null = kembali ke foto bawaan.
   */
  async updateCustomerAvatar(userId: string, dto: UpdateCustomerAvatarDto) {
    await this.requireCustomer(userId);
    if (dto.avatarUrl === null) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { avatarUrl: null },
      });
      return this.me(userId);
    }
    const cloudinary = this.cloudinaryConfig();
    if (!cloudinary) {
      throw new ServiceUnavailableException(
        'Upload foto profil belum dikonfigurasi (Cloudinary)',
      );
    }
    const prefix = `https://res.cloudinary.com/${cloudinary.cloudName}/image/upload/`;
    if (!dto.avatarUrl?.startsWith(prefix)) {
      throw new BadRequestException('URL avatar tidak valid');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: dto.avatarUrl },
    });
    return this.me(userId);
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { ownedShop: true, staffShop: true },
    });
    if (!user) throw new UnauthorizedException('Sesi tidak valid');
    if (!user.isActive) throw new ForbiddenException('Akun dinonaktifkan');
    const shop =
      user.role === UserRole.OWNER
        ? user.ownedShop
        : user.role === UserRole.STAFF
          ? user.staffShop
          : null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      phone: user.phone,
      phoneVerifiedAt: user.phoneVerifiedAt,
      avatarUrl: user.avatarUrl,
      authProvider: user.googleSub ? 'google' : 'email',
      createdAt: user.createdAt,
      ...(user.role === UserRole.STAFF
        ? { staffRole: user.staffRole, staffShopId: user.staffShopId }
        : {}),
      ...(shop
        ? {
            shop: {
              id: shop.id,
              name: shop.name,
              slug: shop.slug,
              status: shop.status,
              statusReason: shop.statusReason,
            },
          }
        : {}),
    };
  }
}
