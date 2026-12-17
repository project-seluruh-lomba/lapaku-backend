import { IsOptional, IsString, MaxLength } from 'class-validator';

/** Laporan ulasan (P18) — alasan opsional dari pelapor. */
export class ReportReviewDto {
  @IsOptional()
  @IsString()
  @MaxLength(300, { message: 'Alasan laporan maksimal 300 karakter' })
  reason?: string;
}
