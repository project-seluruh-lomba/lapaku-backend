import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NotificationType, Prisma, ShopStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CHAT_BLOCK_CODES,
  ChatModerationService,
  type ChatViolationType,
} from './chat-moderation.service';

const EPOCH = new Date(0);
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_MESSAGES = 20;

const SHOP_SELECT = {
  id: true,
  name: true,
  slug: true,
  photoUrl: true,
  address: true,
  status: true,
} satisfies Prisma.ShopSelect;

const CUSTOMER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
} satisfies Prisma.UserSelect;

const LAST_MESSAGE_SELECT = {
  id: true,
  body: true,
  senderId: true,
  product: true,
  createdAt: true,
} satisfies Prisma.ChatMessageSelect;

const LATEST_ORDER_SELECT = {
  id: true,
  code: true,
  status: true,
  total: true,
  createdAt: true,
  customerId: true,
  items: {
    select: { productName: true, quantity: true },
    take: 5,
  },
  _count: { select: { items: true } },
} satisfies Prisma.OrderSelect;

type LatestOrder = Prisma.OrderGetPayload<{
  select: typeof LATEST_ORDER_SELECT;
}>;

type CustomerConversation = Prisma.ConversationGetPayload<{
  include: {
    shop: { select: typeof SHOP_SELECT };
    messages: { select: typeof LAST_MESSAGE_SELECT };
  };
}>;

type OwnerConversation = Prisma.ConversationGetPayload<{
  include: {
    customer: { select: typeof CUSTOMER_SELECT };
    messages: { select: typeof LAST_MESSAGE_SELECT };
  };
}>;

type ChatProductSnapshot = {
  id: string;
  name: string;
  image: string | null;
  price: number;
  originalPrice: number | null;
  discountPercent: number | null;
  stock: number | null;
  stockUnit: string | null;
};

type ChatProductInput = {
  id: string;
  name: string;
  image?: string | null;
  price: number;
  originalPrice?: number | null;
  discountPercent?: number | null;
  stock?: number | null;
  stockUnit?: string | null;
};

type ChatHistoryMessage = {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: Date;
  kind: 'message' | 'violation';
  violationType?: ChatViolationType;
  violationCode?: string;
  product?: ChatProductSnapshot | null;
};

@Injectable()
export class ChatService {
  constructor(
    private prisma: PrismaService,
    private moderation: ChatModerationService,
  ) {}

  private async getOwnedShop(ownerId: string) {
    const shop = await this.prisma.shop.findUnique({
      where: { ownerId },
      select: SHOP_SELECT,
    });
    if (!shop) throw new NotFoundException('Toko tidak ditemukan');
    return shop;
  }

  /**
   * Akun Google wajib sudah memverifikasi nomor HP sebelum memakai chat.
   * Akun email/password dari registrasi selalu punya phoneVerifiedAt.
   */
  private normalizeProduct(
    product?: ChatProductInput | null,
  ): ChatProductSnapshot | null {
    if (!product) return null;
    const name = product.name.trim().slice(0, 200);
    if (!product.id.trim() || !name) return null;
    return {
      id: product.id.trim().slice(0, 64),
      name,
      image: product.image?.trim().slice(0, 1024) || null,
      price: product.price,
      originalPrice: product.originalPrice ?? null,
      discountPercent: product.discountPercent ?? null,
      stock: product.stock ?? null,
      stockUnit: product.stockUnit?.trim().slice(0, 20) || null,
    };
  }

  /**
   * Riwayat chat = pesan normal + entri pelanggaran milik pengirim yang sedang melihat.
   * Pesan yang diblokir tersimpan di ChatModerationLog dan hanya dikembalikan ke pengirimnya,
   * sehingga penerima tidak pernah menerima isi pesan yang diblokir.
   */
  private async historyMessages(
    conversationId: string,
    viewerId: string,
  ): Promise<ChatHistoryMessage[]> {
    const [messages, violations] = await Promise.all([
      this.prisma.chatMessage.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'asc' },
        take: 500,
      }),
      this.prisma.chatModerationLog.findMany({
        where: { conversationId, senderId: viewerId },
        orderBy: { createdAt: 'asc' },
        take: 200,
      }),
    ]);

    const items: ChatHistoryMessage[] = [
      ...messages.map((message) => ({
        ...message,
        kind: 'message' as const,
        product: (message.product as ChatProductSnapshot | null) ?? null,
      })),
      ...violations.map((log) => {
        const violationType = (
          ['contact', 'abuse', 'attachment'].includes(log.type)
            ? log.type
            : 'contact'
        ) as ChatViolationType;
        return {
          id: `violation-${log.id}`,
          conversationId: log.conversationId,
          senderId: log.senderId,
          body: log.body ?? log.excerpt,
          createdAt: log.createdAt,
          kind: 'violation' as const,
          violationType,
          violationCode: CHAT_BLOCK_CODES[violationType],
          product: null,
        };
      }),
    ];

    items.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    return items.slice(-500);
  }

  private async assertCustomerChatAccess(customerId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: customerId },
      select: { googleSub: true, phoneVerifiedAt: true },
    });
    if (!user) throw new NotFoundException('Pengguna tidak ditemukan');
    if (user.googleSub && !user.phoneVerifiedAt) {
      throw new ForbiddenException({
        message:
          'Lengkapi verifikasi nomor HP terlebih dahulu sebelum menggunakan chat.',
        code: 'PHONE_VERIFICATION_REQUIRED',
      });
    }
  }

  /** Maksimal 20 pesan per menit per pengguna; pesan yang diblokir ikut dihitung. */
  private async enforceRateLimit(senderId: string) {
    const since = new Date(Date.now() - RATE_LIMIT_WINDOW_MS);
    const [sent, blocked] = await Promise.all([
      this.prisma.chatMessage.count({
        where: { senderId, createdAt: { gte: since } },
      }),
      this.prisma.chatModerationLog.count({
        where: { senderId, createdAt: { gte: since } },
      }),
    ]);
    if (sent + blocked >= RATE_LIMIT_MAX_MESSAGES) {
      throw new HttpException(
        {
          message: 'Terlalu banyak pesan, coba lagi sebentar.',
          code: 'CHAT_RATE_LIMITED',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private customerSummary(
    conversation: CustomerConversation,
    unreadCount: number,
  ) {
    const lastMessage = conversation.messages[0] ?? null;
    return {
      id: conversation.id,
      shop: conversation.shop,
      lastMessage,
      unreadCount,
      lastMessageAt: conversation.lastMessageAt,
    };
  }

  private orderSummary(order: LatestOrder | null) {
    if (!order) return null;
    const { customerId: _customerId, _count, ...rest } = order;
    return {
      ...rest,
      itemCount: _count.items,
    };
  }

  private ownerSummary(
    conversation: OwnerConversation,
    unreadCount: number,
    latestOrder: LatestOrder | null,
  ) {
    const lastMessage = conversation.messages[0] ?? null;
    return {
      id: conversation.id,
      customer: conversation.customer,
      lastMessage,
      unreadCount,
      lastMessageAt: conversation.lastMessageAt,
      latestOrder: this.orderSummary(latestOrder),
    };
  }

  async customerConversations(customerId: string) {
    await this.assertCustomerChatAccess(customerId);
    const conversations = await this.prisma.conversation.findMany({
      where: { customerId },
      orderBy: { lastMessageAt: 'desc' },
      include: {
        shop: { select: SHOP_SELECT },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: LAST_MESSAGE_SELECT,
        },
      },
    });

    const data = await Promise.all(
      conversations.map(async (conversation) => {
        const unreadCount = await this.prisma.chatMessage.count({
          where: {
            conversationId: conversation.id,
            senderId: { not: customerId },
            createdAt: { gt: conversation.customerLastReadAt ?? EPOCH },
          },
        });
        return this.customerSummary(conversation, unreadCount);
      }),
    );

    return { data };
  }

  async startCustomerConversation(customerId: string, shopSlug: string) {
    await this.assertCustomerChatAccess(customerId);
    const shop = await this.prisma.shop.findFirst({
      where: { slug: shopSlug, status: ShopStatus.aktif },
      select: SHOP_SELECT,
    });
    if (!shop) throw new NotFoundException('Toko tidak ditemukan');

    const now = new Date();
    const conversation = await this.prisma.conversation.upsert({
      where: { shopId_customerId: { shopId: shop.id, customerId } },
      update: { customerLastReadAt: now },
      create: {
        shopId: shop.id,
        customerId,
        customerLastReadAt: now,
      },
      include: {
        shop: { select: SHOP_SELECT },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: LAST_MESSAGE_SELECT,
        },
      },
    });

    const unreadCount = await this.prisma.chatMessage.count({
      where: {
        conversationId: conversation.id,
        senderId: { not: customerId },
        createdAt: { gt: conversation.customerLastReadAt ?? EPOCH },
      },
    });

    return { data: this.customerSummary(conversation, unreadCount) };
  }

  async customerMessages(customerId: string, conversationId: string) {
    await this.assertCustomerChatAccess(customerId);
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, customerId },
      include: { shop: { select: SHOP_SELECT } },
    });
    if (!conversation)
      throw new NotFoundException('Percakapan tidak ditemukan');

    const messages = await this.historyMessages(conversationId, customerId);

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { customerLastReadAt: new Date() },
    });

    return {
      data: {
        conversation: {
          id: conversation.id,
          shop: conversation.shop,
          ownerLastReadAt: conversation.ownerLastReadAt,
        },
        messages,
      },
    };
  }

  async customerSend(
    customerId: string,
    conversationId: string,
    body: string,
    product?: ChatProductInput | null,
  ) {
    await this.assertCustomerChatAccess(customerId);
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, customerId },
      select: {
        id: true,
        shopId: true,
        shop: { select: { ownerId: true, name: true } },
        customer: { select: { name: true } },
      },
    });
    if (!conversation)
      throw new NotFoundException('Percakapan tidak ditemukan');

    const text = body.trim();
    const productSnapshot = this.normalizeProduct(product);
    if (!text && !productSnapshot) {
      throw new BadRequestException('Pesan tidak boleh kosong');
    }

    await this.enforceRateLimit(customerId);
    if (text) {
      await this.moderation.assertAllowed(conversationId, customerId, text);
    }

    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.chatMessage.create({
        data: {
          conversationId,
          senderId: customerId,
          body: text,
          ...(productSnapshot ? { product: productSnapshot } : {}),
        },
      });

      await tx.conversation.update({
        where: { id: conversationId },
        data: {
          lastMessageAt: created.createdAt,
          customerLastReadAt: created.createdAt,
        },
      });

      await tx.notification.create({
        data: {
          userId: conversation.shop.ownerId,
          shopId: conversation.shopId,
          type: NotificationType.chat_message,
          title: 'Pesan baru dari pelanggan',
          message: `${conversation.customer.name} mengirim pesan baru.`,
          data: {
            conversationId,
            shopId: conversation.shopId,
            kind: 'chat',
          },
        },
      });

      return created;
    });

    return { data: message };
  }

  async ownerConversations(ownerId: string) {
    const shop = await this.getOwnedShop(ownerId);
    const conversations = await this.prisma.conversation.findMany({
      where: { shopId: shop.id },
      orderBy: { lastMessageAt: 'desc' },
      include: {
        customer: { select: CUSTOMER_SELECT },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: LAST_MESSAGE_SELECT,
        },
      },
    });

    const customerIds = [
      ...new Set(conversations.map((conversation) => conversation.customerId)),
    ];
    const orders = customerIds.length
      ? await this.prisma.order.findMany({
          where: { shopId: shop.id, customerId: { in: customerIds } },
          orderBy: { createdAt: 'desc' },
          select: LATEST_ORDER_SELECT,
        })
      : [];
    const latestOrderByCustomer = new Map<string, LatestOrder>();
    for (const order of orders) {
      if (order.customerId && !latestOrderByCustomer.has(order.customerId)) {
        latestOrderByCustomer.set(order.customerId, order);
      }
    }

    const data = await Promise.all(
      conversations.map(async (conversation) => {
        const unreadCount = await this.prisma.chatMessage.count({
          where: {
            conversationId: conversation.id,
            senderId: conversation.customerId,
            createdAt: { gt: conversation.ownerLastReadAt ?? EPOCH },
          },
        });
        return this.ownerSummary(
          conversation,
          unreadCount,
          latestOrderByCustomer.get(conversation.customerId) ?? null,
        );
      }),
    );

    return { data };
  }

  async ownerMessages(ownerId: string, conversationId: string) {
    const shop = await this.getOwnedShop(ownerId);
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, shopId: shop.id },
      include: { customer: { select: CUSTOMER_SELECT } },
    });
    if (!conversation)
      throw new NotFoundException('Percakapan tidak ditemukan');

    const messages = await this.historyMessages(conversationId, ownerId);

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { ownerLastReadAt: new Date() },
    });

    const latestOrder = await this.prisma.order.findFirst({
      where: { shopId: shop.id, customerId: conversation.customerId },
      orderBy: { createdAt: 'desc' },
      select: LATEST_ORDER_SELECT,
    });

    return {
      data: {
        conversation: {
          id: conversation.id,
          customer: conversation.customer,
          shop,
          customerLastReadAt: conversation.customerLastReadAt,
          latestOrder: this.orderSummary(latestOrder),
        },
        messages,
      },
    };
  }

  async ownerSend(ownerId: string, conversationId: string, body: string) {
    const shop = await this.getOwnedShop(ownerId);
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, shopId: shop.id },
      select: { id: true, customerId: true },
    });
    if (!conversation)
      throw new NotFoundException('Percakapan tidak ditemukan');

    const text = body.trim();
    if (!text) {
      throw new BadRequestException('Pesan tidak boleh kosong');
    }

    await this.enforceRateLimit(ownerId);
    await this.moderation.assertAllowed(conversationId, ownerId, text);

    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.chatMessage.create({
        data: { conversationId, senderId: ownerId, body: text },
      });

      await tx.conversation.update({
        where: { id: conversationId },
        data: {
          lastMessageAt: created.createdAt,
          ownerLastReadAt: created.createdAt,
        },
      });

      await tx.notification.create({
        data: {
          userId: conversation.customerId,
          shopId: shop.id,
          type: NotificationType.chat_message,
          title: `Pesan baru dari ${shop.name}`,
          message: `Pemilik ${shop.name} mengirim pesan baru.`,
          data: {
            conversationId,
            shopId: shop.id,
            kind: 'chat',
          },
        },
      });

      return created;
    });

    return { data: message };
  }
}
