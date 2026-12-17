import { OrderStatus } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus, { message: 'Status pesanan tidak valid' })
  status!: OrderStatus;

  @ValidateIf(
    (dto: UpdateOrderStatusDto) => dto.status === OrderStatus.dibatalkan,
  )
  @IsString({ message: 'Alasan pembatalan wajib diisi' })
  @MinLength(10, { message: 'Alasan pembatalan minimal 10 karakter' })
  @MaxLength(300, { message: 'Alasan pembatalan maksimal 300 karakter' })
  reason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}
