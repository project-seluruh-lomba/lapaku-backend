import {
  Allow,
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateShopDto {
  @IsOptional()
  @IsString()
  @MinLength(3, { message: 'Nama toko minimal 3 karakter' })
  @MaxLength(100, { message: 'Nama toko maksimal 100 karakter' })
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(20, { message: 'Deskripsi minimal 20 karakter' })
  @MaxLength(500, { message: 'Deskripsi maksimal 500 karakter' })
  description?: string;

  @IsOptional()
  @IsString()
  @MinLength(10, { message: 'Alamat minimal 10 karakter' })
  @MaxLength(300, { message: 'Alamat maksimal 300 karakter' })
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Format email tidak valid' })
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  nib?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  photoUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  addressNote?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  tagline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  whatsapp?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  coordinates?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  pirtValue?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  halalValue?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  internalNote?: string;

  @IsOptional()
  @Allow()
  schedule?: unknown;

  @IsOptional()
  @Allow()
  photos?: unknown;

  @IsOptional()
  @Allow()
  bank?: unknown;

  @IsOptional()
  @Allow()
  nibRegistration?: unknown;

  @IsOptional()
  @Allow()
  deliveryServices?: unknown;

  @IsOptional()
  @Allow()
  operationalHours?: unknown;

  @IsOptional()
  @Allow()
  profileData?: unknown;
}
