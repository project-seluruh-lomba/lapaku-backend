-- AlterTable: foto produk (gambar utama + galeri JSON)
ALTER TABLE `Product` ADD COLUMN `imageUrl` VARCHAR(191) NULL,
    ADD COLUMN `images` JSON NULL;
