import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class AdjustStockDto {
  @IsIn(['tambah', 'kurangi'], { message: 'Jenis penyesuaian tidak valid' })
  mode!: string;

  @Type(() => Number)
  @IsInt({ message: 'Jumlah harus bilangan bulat' })
  @Min(1, { message: 'Jumlah harus lebih dari 0' })
  amount!: number;

  @IsString()
  @MinLength(5, { message: 'Alasan minimal 5 karakter' })
  @MaxLength(200, { message: 'Alasan maksimal 200 karakter' })
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'Catatan maksimal 300 karakter' })
  note?: string;
}
