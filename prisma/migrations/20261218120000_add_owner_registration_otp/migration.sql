-- CreateTable: tantangan OTP verifikasi nomor HP saat pendaftaran Pemilik UMKM.
-- Satu baris per nomor HP; akun owner baru dibuat setelah kode OTP benar.
CREATE TABLE `OwnerRegistrationOtp` (
    `id` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NOT NULL,
    `otpHash` VARCHAR(191) NOT NULL,
    `otpExpiresAt` DATETIME(3) NOT NULL,
    `otpAttempts` INTEGER NOT NULL DEFAULT 0,
    `otpLastSentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `OwnerRegistrationOtp_phone_key`(`phone`),
    INDEX `OwnerRegistrationOtp_otpExpiresAt_idx`(`otpExpiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
