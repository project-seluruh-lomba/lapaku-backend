import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  NotEquals,
} from 'class-validator';

export class StaffAdjustStockDto {
  @Type(() => Number)
  @IsInt({ message: 'Jumlah penyesuaian harus bilangan bulat' })
  @NotEquals(0, { message: 'Jumlah penyesuaian tidak boleh 0' })
  quantityDelta!: number;

  @IsString()
  @MinLength(5, { message: 'Alasan minimal 5 karakter' })
  @MaxLength(200, { message: 'Alasan maksimal 200 karakter' })
  reason!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'Catatan maksimal 300 karakter' })
  note?: string;
}
