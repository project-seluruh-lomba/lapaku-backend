-- AlterTable: foto profil pelanggan dari Google (claim `picture` ID token).
-- Akun manual dibiarkan null; frontend memakai gambar bawaan untuk mereka.
ALTER TABLE `User`
    ADD COLUMN `avatarUrl` VARCHAR(512) NULL;

-- Pendaftaran Google menahan URL foto ini sampai OTP HP terverifikasi,
-- lalu ikut dipindah ke `User` saat akun dibuat.
ALTER TABLE `PendingCustomerRegistration`
    ADD COLUMN `avatarUrl` VARCHAR(512) NULL;
