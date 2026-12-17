import { ForbiddenException } from '@nestjs/common';

/**
 * Gerbang verifikasi nomor HP pasca-login (P19): akun Google yang nomornya
 * belum terverifikasi (phoneVerifiedAt kosong) tidak bisa bertransaksi
 * (checkout/chat/ulasan) sampai OTP HP selesai di /pelanggan/profil/no-hp.
 * Akun email/password dari registrasi selalu punya phoneVerifiedAt,
 * jadi tidak ikut tergate.
 */
export function assertPhoneVerified(
  user: { googleSub?: string | null; phoneVerifiedAt?: Date | null },
  action = 'bertransaksi',
): void {
  if (user.googleSub && !user.phoneVerifiedAt) {
    throw new ForbiddenException({
      message: `Lengkapi verifikasi nomor HP terlebih dahulu sebelum ${action}.`,
      code: 'PHONE_VERIFICATION_REQUIRED',
    });
  }
}
