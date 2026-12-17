import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class SnapItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  id?: string;

  @IsString()
  @MaxLength(255, { message: 'Nama item maksimal 255 karakter' })
  name!: string;

  @IsInt()
  @Min(1, { message: 'Harga item harus bilangan bulat positif' })
  price!: number;

  @IsInt()
  @Min(1)
  @Max(99)
  quantity!: number;
}

export class SnapCustomerDto {
  @IsString()
  @MaxLength(50)
  firstName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  lastName?: string;

  @IsEmail({}, { message: 'Email pelanggan tidak valid' })
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;
}

export class CreateSnapDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,50}$/, {
    message: 'orderId harus 1-50 karakter alfanumerik, strip, atau underscore',
  })
  orderId!: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Pesanan minimal berisi satu item' })
  @ValidateNested({ each: true })
  @Type(() => SnapItemDto)
  items!: SnapItemDto[];

  @ValidateNested()
  @Type(() => SnapCustomerDto)
  customer!: SnapCustomerDto;

  /** Kanal yang diizinkan pada popup Snap, mis. ["gopay"] atau ["bca_va"]. Kosong = ikuti dashboard Midtrans. */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  enabledPayments?: string[];
}

export class MidtransNotificationDto {
  @IsOptional()
  @IsString()
  order_id?: string;

  @IsOptional()
  @IsString()
  status_code?: string;

  @IsOptional()
  @IsString()
  gross_amount?: string;

  @IsOptional()
  @IsString()
  signature_key?: string;

  @IsOptional()
  @IsString()
  transaction_status?: string;

  @IsOptional()
  @IsString()
  fraud_status?: string;

  @IsOptional()
  @IsString()
  transaction_id?: string;

  @IsOptional()
  @IsString()
  payment_type?: string;
}
