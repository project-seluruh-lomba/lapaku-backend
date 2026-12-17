-- AlterTable: akun Google-only tidak punya password lokal; catat subject Google
-- dan waktu verifikasi nomor HP untuk pelanggan.
ALTER TABLE `User`
    MODIFY `passwordHash` VARCHAR(191) NULL,
    ADD COLUMN `googleSub` VARCHAR(191) NULL,
    ADD COLUMN `phoneVerifiedAt` DATETIME(3) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `User_googleSub_key` ON `User`(`googleSub`);

-- Akun pelanggan lama yang sudah punya nomor HP dari registrasi password
-- dianggap sudah terverifikasi (tidak digerbang ulang) — samakan dengan createdAt.
UPDATE `User`
SET `phoneVerifiedAt` = `createdAt`
WHERE `phone` IS NOT NULL AND `phoneVerifiedAt` IS NULL;

-- CreateTable: pendaftaran pelanggan menunggu verifikasi OTP HP.
-- Akun User baru dibuat hanya setelah OTP benar.
CREATE TABLE `PendingCustomerRegistration` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NULL,
    `googleSub` VARCHAR(191) NULL,
    `otpHash` VARCHAR(191) NOT NULL,
    `otpExpiresAt` DATETIME(3) NOT NULL,
    `otpAttempts` INTEGER NOT NULL DEFAULT 0,
    `otpLastSentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PendingCustomerRegistration_email_key`(`email`),
    UNIQUE INDEX `PendingCustomerRegistration_googleSub_key`(`googleSub`),
    INDEX `PendingCustomerRegistration_phone_idx`(`phone`),
    INDEX `PendingCustomerRegistration_otpExpiresAt_idx`(`otpExpiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
