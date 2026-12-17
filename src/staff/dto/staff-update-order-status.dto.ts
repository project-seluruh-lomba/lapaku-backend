import { OrderStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class StaffUpdateOrderStatusDto {
  @IsEnum(OrderStatus, { message: 'Status pesanan tidak valid' })
  status!: OrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'Alasan maksimal 300 karakter' })
  reason?: string;
}
