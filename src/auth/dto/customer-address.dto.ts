import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/** Alamat tersimpan pelanggan (P13) — bentuk terstruktur yang sama dengan frontend. */
export class CreateCustomerAddressDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  label?: string;

  @IsString()
  @MinLength(2, { message: 'Nama penerima minimal 2 karakter' })
  @MaxLength(100)
  recipientName!: string;

  @IsString()
  @Matches(/^\+?[0-9\s().-]{9,20}$/, { message: 'Nomor HP tidak valid' })
  phone!: string;

  @IsString()
  @MinLength(10, { message: 'Detail alamat minimal 10 karakter' })
  @MaxLength(500)
  detail!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  kelurahan?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  kecamatan?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  lat?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  lon?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateCustomerAddressDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  label?: string;

  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'Nama penerima minimal 2 karakter' })
  @MaxLength(100)
  recipientName?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9\s().-]{9,20}$/, { message: 'Nomor HP tidak valid' })
  phone?: string;

  @IsOptional()
  @IsString()
  @MinLength(10, { message: 'Detail alamat minimal 10 karakter' })
  @MaxLength(500)
  detail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  kelurahan?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  kecamatan?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  lat?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  lon?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
