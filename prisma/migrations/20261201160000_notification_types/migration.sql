-- Extend notification types untuk PRD O10
ALTER TABLE `Notification` MODIFY `type` ENUM('order_new', 'order_cancelled', 'low_stock', 'shop_approved', 'shop_rejected', 'shop_deactivated') NOT NULL DEFAULT 'order_new';
