import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterOwnerDto {
  @IsString()
  @MinLength(2, { message: 'Nama pemilik minimal 2 karakter' })
  @MaxLength(80, { message: 'Nama pemilik maksimal 80 karakter' })
  name!: string;

  @IsEmail({}, { message: 'Format email tidak valid' })
  email!: string;

  @IsString()
  @MinLength(8, { message: 'Password minimal 8 karakter' })
  @MaxLength(72, { message: 'Password maksimal 72 karakter' })
  password!: string;

  @IsString()
  @MinLength(8, { message: 'Konfirmasi password minimal 8 karakter' })
  @MaxLength(72, { message: 'Konfirmasi password maksimal 72 karakter' })
  confirmPassword!: string;

  @IsString()
  @MinLength(2, { message: 'Nama toko minimal 2 karakter' })
  @MaxLength(80, { message: 'Nama toko maksimal 80 karakter' })
  shopName!: string;

  @IsString()
  @MinLength(8, { message: 'Nomor HP minimal 8 karakter' })
  @MaxLength(20, { message: 'Nomor HP maksimal 20 karakter' })
  phone!: string;

  @IsString()
  @MinLength(10, { message: 'Alamat minimal 10 karakter' })
  @MaxLength(300, { message: 'Alamat maksimal 300 karakter' })
  address!: string;

  @IsString()
  @MinLength(10, { message: 'Deskripsi minimal 10 karakter' })
  @MaxLength(500, { message: 'Deskripsi maksimal 500 karakter' })
  description!: string;

  @IsOptional()
  @Matches(/^\d{13}$/, { message: 'NIB harus 13 digit angka' })
  nib?: string;

  /** Slogan/keunikan merek yang tayang di profil toko (opsional). */
  @IsOptional()
  @IsString()
  @MaxLength(160, { message: 'Slogan maksimal 160 karakter' })
  tagline?: string;

  /** Kode OTP 6 digit dari WhatsApp untuk verifikasi nomor HP pemilik. */
  @Matches(/^\d{6}$/, { message: 'Kode OTP harus 6 digit angka' })
  otpCode!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'URL foto usaha maksimal 500 karakter' })
  photoUrl?: string;
}
