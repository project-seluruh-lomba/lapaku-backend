import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export const STAFF_ORDER_STATUS_FILTERS = [
  'semua',
  'pending',
  'diproses',
  'selesai',
  'dibatalkan',
] as const;

export class StaffOrderQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(STAFF_ORDER_STATUS_FILTERS, { message: 'Status pesanan tidak valid' })
  status?: (typeof STAFF_ORDER_STATUS_FILTERS)[number];

  @IsOptional()
  @IsString()
  fulfillment?: string;

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;
}
