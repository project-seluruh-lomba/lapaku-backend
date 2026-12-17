import { IsBoolean, IsIn, IsOptional } from 'class-validator';

export class UpdateStaffStatusDto {
  @IsOptional()
  @IsIn(['Aktif', 'Nonaktif'], { message: 'Status staf tidak valid' })
  status?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
