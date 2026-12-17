import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export const CUSTOMER_ORDER_STATUS_FILTERS = [
  'semua',
  'pending',
  'diproses',
  'selesai',
  'dibatalkan',
] as const;

export class MyOrdersQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(CUSTOMER_ORDER_STATUS_FILTERS, {
    message: 'Status pesanan tidak valid',
  })
  status?: (typeof CUSTOMER_ORDER_STATUS_FILTERS)[number];

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;
}
