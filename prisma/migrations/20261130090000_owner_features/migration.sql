-- Owner/UMKM feature expansion

ALTER TABLE `User`
  ADD COLUMN `phone` VARCHAR(191) NULL,
  ADD COLUMN `avatarColor` VARCHAR(191) NULL,
  ADD COLUMN `staffRole` VARCHAR(191) NULL,
  ADD COLUMN `staffShiftId` VARCHAR(191) NULL,
  ADD COLUMN `staffWorkDays` JSON NULL,
  ADD COLUMN `staffBranch` VARCHAR(191) NULL,
  ADD COLUMN `staffInternalNote` TEXT NULL,
  ADD COLUMN `staffLastActive` DATETIME(3) NULL,
  ADD COLUMN `staffLastActiveDevice` VARCHAR(191) NULL;

ALTER TABLE `Shop`
  ADD COLUMN `email` VARCHAR(191) NULL,
  ADD COLUMN `addressNote` TEXT NULL,
  ADD COLUMN `operationalHours` JSON NULL,
  ADD COLUMN `profileData` JSON NULL;

ALTER TABLE `Product`
  ADD COLUMN `sku` VARCHAR(191) NULL,
  ADD COLUMN `description` TEXT NULL,
  ADD COLUMN `detail` VARCHAR(191) NULL,
  ADD COLUMN `stockUnit` VARCHAR(191) NOT NULL DEFAULT 'pcs',
  ADD COLUMN `minStock` INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN `sold` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `etalaseStatus` ENUM('aktif', 'nonaktif') NOT NULL DEFAULT 'aktif',
  ADD COLUMN `favorite` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `seasonal` BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX `Product_shopId_sku_key` ON `Product`(`shopId`, `sku`);
CREATE INDEX `Product_shopId_etalaseStatus_idx` ON `Product`(`shopId`, `etalaseStatus`);

ALTER TABLE `Order`
  MODIFY `customerId` VARCHAR(191) NULL,
  ADD COLUMN `customerName` VARCHAR(191) NOT NULL DEFAULT 'Pelanggan',
  ADD COLUMN `customerPhone` VARCHAR(191) NULL,
  ADD COLUMN `fulfillment` VARCHAR(191) NOT NULL DEFAULT 'ambil',
  ADD COLUMN `address` TEXT NULL,
  ADD COLUMN `note` TEXT NULL,
  ADD COLUMN `paymentMethod` VARCHAR(191) NOT NULL DEFAULT 'Tunai',
  ADD COLUMN `paymentStatus` VARCHAR(191) NOT NULL DEFAULT 'belum',
  ADD COLUMN `cancelReason` TEXT NULL,
  ADD COLUMN `source` VARCHAR(191) NOT NULL DEFAULT 'storefront';

CREATE INDEX `Order_shopId_createdAt_idx` ON `Order`(`shopId`, `createdAt`);

ALTER TABLE `OrderItem`
  ADD COLUMN `productId` VARCHAR(191) NULL,
  ADD COLUMN `note` VARCHAR(191) NULL;

CREATE INDEX `OrderItem_productId_idx` ON `OrderItem`(`productId`);
ALTER TABLE `OrderItem` ADD CONSTRAINT `OrderItem_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE `StockMovement` (
  `id` VARCHAR(191) NOT NULL,
  `shopId` VARCHAR(191) NOT NULL,
  `productId` VARCHAR(191) NOT NULL,
  `type` ENUM('IN', 'OUT', 'ADJUST') NOT NULL,
  `delta` INTEGER NOT NULL,
  `stockBefore` INTEGER NOT NULL,
  `stockAfter` INTEGER NOT NULL,
  `reason` VARCHAR(191) NULL,
  `note` TEXT NULL,
  `actorId` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `StockMovement_shopId_createdAt_idx`(`shopId`, `createdAt`),
  INDEX `StockMovement_productId_createdAt_idx`(`productId`, `createdAt`),
  INDEX `StockMovement_actorId_idx`(`actorId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `FinanceTransaction` (
  `id` VARCHAR(191) NOT NULL,
  `shopId` VARCHAR(191) NOT NULL,
  `type` ENUM('expense', 'income') NOT NULL,
  `source` ENUM('manual', 'otomatis') NOT NULL DEFAULT 'manual',
  `reference` VARCHAR(191) NOT NULL,
  `title` VARCHAR(191) NOT NULL,
  `detail` TEXT NULL,
  `vendor` VARCHAR(191) NULL,
  `invoiceNumber` VARCHAR(191) NULL,
  `amount` INTEGER NOT NULL,
  `categoryId` VARCHAR(191) NULL,
  `paymentMethod` ENUM('kas', 'transfer', 'qris') NULL,
  `paymentLabel` VARCHAR(191) NULL,
  `date` DATETIME(3) NOT NULL,
  `timeLabel` VARCHAR(191) NULL,
  `attachmentUrl` VARCHAR(191) NULL,
  `createdById` VARCHAR(191) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `FinanceTransaction_shopId_reference_key`(`shopId`, `reference`),
  INDEX `FinanceTransaction_shopId_date_idx`(`shopId`, `date`),
  INDEX `FinanceTransaction_shopId_type_date_idx`(`shopId`, `type`, `date`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `StockMovement` ADD CONSTRAINT `StockMovement_shopId_fkey` FOREIGN KEY (`shopId`) REFERENCES `Shop`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `StockMovement` ADD CONSTRAINT `StockMovement_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `StockMovement` ADD CONSTRAINT `StockMovement_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `FinanceTransaction` ADD CONSTRAINT `FinanceTransaction_shopId_fkey` FOREIGN KEY (`shopId`) REFERENCES `Shop`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `FinanceTransaction` ADD CONSTRAINT `FinanceTransaction_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;