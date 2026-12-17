import {
  Allow,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateStaffDto {
  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'Nama staf minimal 2 karakter' })
  @MaxLength(100, { message: 'Nama staf maksimal 100 karakter' })
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Password minimal 8 karakter' })
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsIn(['Aktif', 'Nonaktif'])
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  role?: string;

  @IsOptional()
  @Allow()
  shiftId?: string;

  @IsOptional()
  @Allow()
  workDays?: unknown;

  @IsOptional()
  @Allow()
  branch?: string;

  @IsOptional()
  @Allow()
  internalNote?: string;
}
