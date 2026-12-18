import { IsString, MaxLength } from 'class-validator';

export class UpdateShopPhotoDto {
  /** secure_url Cloudinary hasil signed upload foto sampul toko. */
  @IsString()
  @MaxLength(500, { message: 'URL foto maksimal 500 karakter' })
  photoUrl!: string;
}
