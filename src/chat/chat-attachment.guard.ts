import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import {
  CHAT_BLOCK_CODES,
  CHAT_BLOCK_MESSAGES,
  ChatModerationService,
} from './chat-moderation.service';

const ATTACHMENT_KEY_PATTERN =
  /^(?:attach|lampir|image|video|audio|voice|file|media|photo|foto|picture|document|doc|dokumen|sticker|stiker|pdf|gif|thumbnail|upload)/;

/**
 * Chat hanya teks. Field lampiran (image/video/file/attachment/...) ditolak 400
 * dengan kode CHAT_ATTACHMENT_NOT_ALLOWED sebelum DTO global menolaknya mentah.
 */
@Injectable()
export class ChatAttachmentGuard implements CanActivate {
  constructor(private moderation: ChatModerationService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      body?: unknown;
      user?: AuthUser;
      params?: Record<string, string>;
    }>();
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return true;

    const attachmentKey = Object.keys(body).find((key) =>
      ATTACHMENT_KEY_PATTERN.test(key.toLowerCase()),
    );
    if (!attachmentKey) return true;

    const conversationId = request.params?.id ?? '';
    const senderId = request.user?.id ?? '';
    if (conversationId && senderId) {
      await this.moderation.recordViolation(
        conversationId,
        senderId,
        'attachment',
        `[lampiran:${attachmentKey}]`,
      );
    }

    throw new BadRequestException({
      message: CHAT_BLOCK_MESSAGES.attachment,
      code: CHAT_BLOCK_CODES.attachment,
    });
  }
}
