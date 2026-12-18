import { IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Payload kunjungan storefront dari browser pembeli. `visitorId` adalah UUID
 * acak yang disimpan browser untuk deduplikasi, `source` asal kunjungan.
 */
export class RecordShopVisitDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  visitorId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  source?: string;
}
