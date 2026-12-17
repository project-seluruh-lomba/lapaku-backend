-- Add chat_message notification type (P17/P10)
ALTER TABLE `Notification` MODIFY `type` ENUM('order_new', 'order_created', 'order_processed', 'order_completed', 'order_cancelled', 'low_stock', 'shop_approved', 'shop_rejected', 'shop_deactivated', 'chat_message') NOT NULL DEFAULT 'order_new';

-- CreateTable
CREATE TABLE `ChatModerationLog` (
    `id` VARCHAR(191) NOT NULL,
    `conversationId` VARCHAR(191) NOT NULL,
    `senderId` VARCHAR(191) NOT NULL,
    `type` VARCHAR(191) NOT NULL,
    `excerpt` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ChatModerationLog_conversationId_createdAt_idx`(`conversationId`, `createdAt`),
    INDEX `ChatModerationLog_senderId_createdAt_idx`(`senderId`, `createdAt`),
    INDEX `ChatModerationLog_type_createdAt_idx`(`type`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ChatModerationLog` ADD CONSTRAINT `ChatModerationLog_conversationId_fkey` FOREIGN KEY (`conversationId`) REFERENCES `Conversation`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatModerationLog` ADD CONSTRAINT `ChatModerationLog_senderId_fkey` FOREIGN KEY (`senderId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
