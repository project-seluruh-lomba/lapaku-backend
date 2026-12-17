import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateCustomerProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'Nama minimal 2 karakter' })
  @MaxLength(100, { message: 'Nama maksimal 100 karakter' })
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9\s-]{8,20}$/, {
    message: 'Nomor HP tidak valid (8-20 karakter, boleh diawali +62)',
  })
  phone?: string;
}

export class UpdateCustomerAvatarDto {
  /** null = kembalikan ke foto bawaan. Selain itu wajib URL hasil upload Cloudinary. */
  @IsOptional()
  @IsString()
  @MaxLength(512, { message: 'URL avatar terlalu panjang' })
  avatarUrl?: string | null;
}

export class ChangeCustomerPasswordDto {
  @IsString()
  @MinLength(1, { message: 'Password lama wajib diisi' })
  currentPassword!: string;

  @IsString()
  @MinLength(8, { message: 'Password baru minimal 8 karakter' })
  @MaxLength(72, { message: 'Password baru maksimal 72 karakter' })
  newPassword!: string;
}
