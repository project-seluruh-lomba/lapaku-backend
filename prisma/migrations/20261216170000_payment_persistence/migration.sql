-- CreateTable
CREATE TABLE `Payment` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `orderCode` VARCHAR(191) NOT NULL,
    `gateway` VARCHAR(191) NOT NULL DEFAULT 'midtrans',
    `method` VARCHAR(191) NULL,
    `amount` INTEGER NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'menunggu',
    `snapToken` VARCHAR(255) NULL,
    `transactionId` VARCHAR(191) NULL,
    `rawStatus` VARCHAR(191) NULL,
    `paidAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Payment_orderId_idx`(`orderId`),
    INDEX `Payment_orderCode_idx`(`orderCode`),
    INDEX `Payment_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Normalisasi kosakata paymentStatus lama (`lunas`/`batal`) ke kosakata PRD (`dibayar`/`gagal`).
UPDATE `Order` SET `paymentStatus` = 'dibayar' WHERE `paymentStatus` = 'lunas';
UPDATE `Order` SET `paymentStatus` = 'gagal' WHERE `paymentStatus` = 'batal';

-- Backfill: satu record Payment untuk setiap pesanan yang sudah ada.
INSERT INTO `Payment` (`id`, `orderId`, `orderCode`, `gateway`, `method`, `amount`, `status`, `snapToken`, `transactionId`, `rawStatus`, `paidAt`, `createdAt`, `updatedAt`)
SELECT UUID(), o.id, o.code, IF(o.paymentMethod = 'Online', 'midtrans', 'manual'), o.paymentMethod, o.total, o.paymentStatus, NULL, NULL, NULL, IF(o.paymentStatus = 'dibayar', o.completedAt, NULL), o.createdAt, NOW(3) FROM `Order` o;
