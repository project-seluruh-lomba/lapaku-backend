import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export const STOCK_MOVEMENT_FILTER_TYPES = [
  'stok_awal',
  'penjualan',
  'pembatalan',
  'penyesuaian',
  'IN',
  'OUT',
  'ADJUST',
] as const;

export class StaffStockMovementQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(STOCK_MOVEMENT_FILTER_TYPES, {
    message: 'Jenis pergerakan stok tidak valid',
  })
  type?: (typeof STOCK_MOVEMENT_FILTER_TYPES)[number];

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;
}
