import { Type } from 'class-transformer';
import {
  Allow,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateProductDto {
  @IsString()
  @MinLength(3, { message: 'Nama produk minimal 3 karakter' })
  @MaxLength(100, { message: 'Nama produk maksimal 100 karakter' })
  name!: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @Type(() => Number)
  @IsInt({ message: 'Harga harus bilangan bulat rupiah' })
  @Min(1, { message: 'Harga harus lebih dari 0' })
  price!: number;

  @Type(() => Number)
  @IsInt({ message: 'Stok harus bilangan bulat' })
  @Min(0, { message: 'Stok tidak boleh negatif' })
  stock!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'minStock harus bilangan bulat' })
  @Min(0, { message: 'minStock tidak boleh negatif' })
  minStock?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Deskripsi maksimal 500 karakter' })
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  detail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  stockUnit?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  sku?: string;

  @IsOptional()
  @IsIn(['aktif', 'nonaktif'])
  etalase?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  favorite?: boolean;

  @IsOptional()
  @IsBoolean()
  seasonal?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageUrl?: string;

  /** Galeri foto tambahan (URL Cloudinary hasil signed upload). */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  images?: string[];

  /** Diskon Flash Sale persen (0–99); kosong/0 = tidak ada flash sale. */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Diskon flash sale harus bilangan bulat persen' })
  @Min(0)
  @Max(99)
  discountPercent?: number | null;

  /** Batas akhir flash sale (ISO string); kosong = tanpa batas waktu. */
  @IsOptional()
  @IsDateString()
  flashSaleEndsAt?: string | null;

  @IsOptional()
  @Allow()
  photos?: unknown;
}
