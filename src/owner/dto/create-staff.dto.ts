import {
  Allow,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateStaffDto {
  @IsString()
  @MinLength(2, { message: 'Nama staf minimal 2 karakter' })
  @MaxLength(100, { message: 'Nama staf maksimal 100 karakter' })
  name!: string;

  @IsEmail({}, { message: 'Format email tidak valid' })
  email!: string;

  @IsString()
  @MinLength(8, { message: 'Password minimal 8 karakter' })
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsIn(['Aktif', 'Nonaktif'])
  status?: string;

  @IsOptional()
  @Allow()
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
