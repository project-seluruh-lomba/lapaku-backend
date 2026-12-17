-- Simpan isi pesan pelanggaran agar bubble gagal kirim tetap tampil setelah reload halaman.
ALTER TABLE `ChatModerationLog` ADD COLUMN `body` TEXT NULL;
