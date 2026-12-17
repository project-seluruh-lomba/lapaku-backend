import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/** Nomor HP diterima dalam format E.164 setelah dinormalisasi frontend
 *  (mis. +6281234567890) — normalisasi toleran tetap dilakukan di service. */
const PHONE_PATTERN = /^[+\d][\d\s().-]{7,19}$/;

export class RegisterCustomerEmailDto {
  @IsString()
  @MinLength(2, { message: 'Nama minimal 2 karakter' })
  @MaxLength(100, { message: 'Nama maksimal 100 karakter' })
  name!: string;

  @IsEmail({}, { message: 'Format email tidak valid' })
  email!: string;

  @IsString()
  @Matches(PHONE_PATTERN, { message: 'Format nomor HP tidak valid' })
  phone!: string;

  @IsString()
  @MinLength(8, { message: 'Password minimal 8 karakter' })
  @MaxLength(72, { message: 'Password maksimal 72 karakter' })
  password!: string;

  @IsString()
  @MinLength(8, { message: 'Konfirmasi password minimal 8 karakter' })
  @MaxLength(72, { message: 'Konfirmasi password maksimal 72 karakter' })
  confirmPassword!: string;
}

export class RegisterCustomerGoogleDto {
  /** Salah satu wajib diisi (service menolak bila keduanya kosong):
   *  - `code`: authorization code dari OAuth2 code client popup (alur tombol
   *    custom Register) — ditukar di server memakai client secret.
   *  - `idToken`: ID token GIS — diverifikasi langsung di server.
   *  Keduanya tidak pernah dipercaya mentah-mentah. */
  @IsOptional()
  @IsString()
  @MinLength(10, { message: 'Token Google tidak valid' })
  idToken?: string;

  @IsOptional()
  @IsString()
  @MinLength(10, { message: 'Kode Google tidak valid' })
  code?: string;

  @IsString()
  @Matches(PHONE_PATTERN, { message: 'Format nomor HP tidak valid' })
  phone!: string;
}

export class GoogleLoginDto {
  @IsOptional()
  @IsString()
  @MinLength(10, { message: 'Token Google tidak valid' })
  idToken?: string;

  @IsOptional()
  @IsString()
  @MinLength(10, { message: 'Kode Google tidak valid' })
  code?: string;
}

export class VerifyCustomerOtpDto {
  @IsString()
  @MinLength(1, { message: 'Sesi pendaftaran tidak valid' })
  pendingId!: string;

  @Matches(/^\d{6}$/, { message: 'Kode OTP harus 6 digit angka' })
  code!: string;
}

/** Minta OTP verifikasi nomor HP pasca-login (P19). */
export class RequestPhoneOtpDto {
  @IsString()
  @Matches(PHONE_PATTERN, { message: 'Format nomor HP tidak valid' })
  phone!: string;
}

/** Verifikasi OTP nomor HP pasca-login (P19). */
export class VerifyPhoneOtpDto {
  @IsString()
  @Matches(PHONE_PATTERN, { message: 'Format nomor HP tidak valid' })
  phone!: string;

  @Matches(/^\d{6}$/, { message: 'Kode OTP harus 6 digit angka' })
  code!: string;
}

export class ResendCustomerOtpDto {
  @IsString()
  @MinLength(1, { message: 'Sesi pendaftaran tidak valid' })
  pendingId!: string;
}
