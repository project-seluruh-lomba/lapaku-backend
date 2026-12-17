-- AlterTable: Flash Sale (P20) pada produk
ALTER TABLE `Product` ADD COLUMN `discountPercent` INTEGER NULL;
ALTER TABLE `Product` ADD COLUMN `flashSaleEndsAt` DATETIME(3) NULL;

-- AlterTable: alamat terstruktur (P13) pada CustomerAddress
ALTER TABLE `CustomerAddress` ADD COLUMN `detail` TEXT NULL;
ALTER TABLE `CustomerAddress` ADD COLUMN `kelurahan` VARCHAR(191) NULL;
ALTER TABLE `CustomerAddress` ADD COLUMN `kecamatan` VARCHAR(191) NULL;
ALTER TABLE `CustomerAddress` ADD COLUMN `city` VARCHAR(191) NULL;
ALTER TABLE `CustomerAddress` ADD COLUMN `postalCode` VARCHAR(191) NULL;
ALTER TABLE `CustomerAddress` ADD COLUMN `note` VARCHAR(191) NULL;
ALTER TABLE `CustomerAddress` ADD COLUMN `lat` VARCHAR(191) NULL;
ALTER TABLE `CustomerAddress` ADD COLUMN `lon` VARCHAR(191) NULL;

-- Baris lama: detail diisi dari alamat lengkap yang sudah tersimpan.
UPDATE `CustomerAddress` SET `detail` = `address`;
ALTER TABLE `CustomerAddress` MODIFY COLUMN `detail` TEXT NOT NULL;
