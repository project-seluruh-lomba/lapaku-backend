import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CancelOrderDto {
  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'Alasan pembatalan maksimal 300 karakter' })
  cancelReason?: string;
}
