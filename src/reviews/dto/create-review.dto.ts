import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Buat ulasan produk (P18): dari pesanan selesai milik pelanggan sendiri. */
export class CreateReviewDto {
  @IsString()
  orderId!: string;

  @IsString()
  productId!: string;

  @Type(() => Number)
  @IsInt({ message: 'Rating harus bilangan bulat 1–5' })
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: 'Ulasan maksimal 1000 karakter' })
  comment?: string;

  /** URL foto ulasan hasil signed upload Cloudinary (folder ratis/reviews). */
  @IsOptional()
  @IsString()
  @MaxLength(512)
  imageUrl?: string;
}
