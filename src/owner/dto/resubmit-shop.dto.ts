import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class ResubmitShopDto {
  @IsOptional()
  @IsString()
  @MinLength(3, { message: 'Nama toko minimal 3 karakter' })
  @MaxLength(100, { message: 'Nama toko maksimal 100 karakter' })
  shopName?: string;

  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Nomor HP minimal 8 karakter' })
  @MaxLength(20, { message: 'Nomor HP maksimal 20 karakter' })
  phone?: string;

  @IsOptional()
  @IsString()
  @MinLength(10, { message: 'Alamat minimal 10 karakter' })
  @MaxLength(300, { message: 'Alamat maksimal 300 karakter' })
  address?: string;

  @IsOptional()
  @IsString()
  @MinLength(20, { message: 'Deskripsi minimal 20 karakter' })
  @MaxLength(500, { message: 'Deskripsi maksimal 500 karakter' })
  description?: string;

  @IsOptional()
  @ValidateIf((dto: ResubmitShopDto) => dto.nib !== '')
  @Matches(/^\d{13}$/, { message: 'NIB harus 13 digit angka' })
  nib?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'URL foto usaha maksimal 500 karakter' })
  photoUrl?: string;
}
