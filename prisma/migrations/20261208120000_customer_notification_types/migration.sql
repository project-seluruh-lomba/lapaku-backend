-- Add notification types untuk notifikasi pesanan pelanggan (PRD P10)
ALTER TABLE `Notification` MODIFY `type` ENUM('order_new', 'order_created', 'order_processed', 'order_completed', 'order_cancelled', 'low_stock', 'shop_approved', 'shop_rejected', 'shop_deactivated') NOT NULL DEFAULT 'order_new';
