import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export const STAFF_PRODUCT_STOCK_FILTERS = [
  'semua',
  'menipis',
  'habis',
  'aman',
] as const;

export class StaffProductQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsIn(['true', 'false'], { message: 'isActive harus true atau false' })
  isActive?: string;

  @IsOptional()
  @IsIn(['true', 'false'], { message: 'lowStock harus true atau false' })
  lowStock?: string;

  @IsOptional()
  @IsIn(STAFF_PRODUCT_STOCK_FILTERS, { message: 'stockStatus tidak valid' })
  stockStatus?: (typeof STAFF_PRODUCT_STOCK_FILTERS)[number];
}
