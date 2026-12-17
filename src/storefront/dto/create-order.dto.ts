import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class CreateOrderItemDto {
  @IsString()
  productId!: string;

  @Type(() => Number)
  @IsInt({ message: 'Jumlah harus bilangan bulat' })
  @Min(1, { message: 'Jumlah minimal 1' })
  @Max(99, { message: 'Jumlah maksimal 99' })
  quantity!: number;
}

export class CreateOrderDto {
  @IsString()
  shopSlug!: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Pesanan minimal berisi satu produk' })
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items!: CreateOrderItemDto[];

  @IsOptional()
  @IsIn(['ambil', 'antar'], { message: 'Tujuan pemesanan tidak valid' })
  fulfillment?: 'ambil' | 'antar';

  @ValidateIf((dto: CreateOrderDto) => dto.fulfillment === 'antar')
  @IsString({ message: 'Alamat wajib diisi untuk pengiriman' })
  @MinLength(10, { message: 'Alamat minimal 10 karakter' })
  @MaxLength(300, { message: 'Alamat maksimal 300 karakter' })
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'Catatan maksimal 300 karakter' })
  note?: string;

  @IsOptional()
  @IsIn(['Tunai', 'Transfer Bank', 'Online'], {
    message: 'Metode pembayaran tidak valid',
  })
  paymentMethod?: 'Tunai' | 'Transfer Bank' | 'Online';
}
