import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ChatProductDto {
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  id!: string;

  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(1024)
  @Matches(/^(https?:\/\/|\/)/, { message: 'URL foto produk tidak valid' })
  image?: string | null;

  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  price!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  originalPrice?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  discountPercent?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  stock?: number | null;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(20)
  stockUnit?: string | null;
}

export class SendChatMessageDto {
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: 'Pesan maksimal 1000 karakter' })
  body?: string;

  /** Snapshot produk yang dikirim pelanggan dari halaman detail produk. */
  @IsOptional()
  @ValidateNested()
  @Type(() => ChatProductDto)
  product?: ChatProductDto;
}
