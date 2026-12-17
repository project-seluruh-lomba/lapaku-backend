import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateFinanceDto {
  @IsDateString({}, { message: 'Tanggal tidak valid' })
  date!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  categoryId?: string;

  @Type(() => Number)
  @IsInt({ message: 'Nominal harus bilangan bulat rupiah' })
  @Min(1, { message: 'Nominal harus lebih dari 0' })
  amount!: number;

  @IsString()
  @MinLength(3, { message: 'Deskripsi minimal 3 karakter' })
  @MaxLength(200, { message: 'Deskripsi maksimal 200 karakter' })
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  vendor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  invoiceNumber?: string;

  @IsOptional()
  @IsIn(['kas', 'transfer', 'qris'])
  paymentMethod?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  paymentLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  timeLabel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  attachmentUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference?: string;
}
