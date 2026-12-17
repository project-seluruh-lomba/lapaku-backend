import { IsString, MaxLength, MinLength } from 'class-validator';

export class StaffChangePasswordDto {
  @IsString()
  @MinLength(1, { message: 'Password lama wajib diisi' })
  currentPassword!: string;

  @IsString()
  @MinLength(8, { message: 'Password baru minimal 8 karakter' })
  @MaxLength(72, { message: 'Password baru maksimal 72 karakter' })
  newPassword!: string;
}
