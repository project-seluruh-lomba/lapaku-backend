import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { OwnerChatController } from './owner-chat.controller';
import { ChatService } from './chat.service';
import { ChatModerationService } from './chat-moderation.service';
import { ChatAttachmentGuard } from './chat-attachment.guard';

@Module({
  controllers: [ChatController, OwnerChatController],
  providers: [ChatService, ChatModerationService, ChatAttachmentGuard],
})
export class ChatModule {}
