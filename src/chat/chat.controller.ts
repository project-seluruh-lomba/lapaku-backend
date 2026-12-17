import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { ChatService } from './chat.service';
import { SendChatMessageDto } from './dto/send-chat-message.dto';
import { ChatAttachmentGuard } from './chat-attachment.guard';

@ApiTags('Customer - Chat')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CUSTOMER)
@Controller('customer/chat')
export class ChatController {
  constructor(private service: ChatService) {}

  @Get('conversations')
  listConversations(@CurrentUser() user: AuthUser) {
    return this.service.customerConversations(user.id);
  }

  @Post('shops/:slug/conversation')
  startConversation(
    @CurrentUser() user: AuthUser,
    @Param('slug') slug: string,
  ) {
    return this.service.startCustomerConversation(user.id, slug);
  }

  @Get('conversations/:id/messages')
  getMessages(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.customerMessages(user.id, id);
  }

  @Post('conversations/:id/messages')
  @UseGuards(ChatAttachmentGuard)
  sendMessage(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: SendChatMessageDto,
  ) {
    return this.service.customerSend(user.id, id, dto.body ?? '', dto.product);
  }
}
