import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class StaffNotificationQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['true', 'false'], { message: 'unreadOnly harus true atau false' })
  unreadOnly?: string;
}
