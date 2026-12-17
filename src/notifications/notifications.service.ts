import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { getPagination } from '../common/utils/helpers';
import { NotificationQueryDto } from './dto/notification-query.dto';

type NotificationPayload = Prisma.NotificationGetPayload<
  Record<string, never>
>;

type NotificationData = {
  orderId?: string;
  orderCode?: string;
  conversationId?: string;
  shopId?: string;
  kind?: string;
} | null;

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService) {}

  async list(userId: string, query: NotificationQueryDto) {
    const { page, limit, skip, take } = getPagination(query.page, query.limit);
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(query.unreadOnly === 'true' ? { isRead: false } : {}),
    };

    const [total, items, unread] = await Promise.all([
      this.prisma.notification.count({ where }),
      this.prisma.notification.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
    ]);

    return {
      data: items.map((notification) => this.mapNotification(notification)),
      meta: { page, limit, total },
      summary: { unread },
    };
  }

  async markRead(userId: string, notificationId: string) {
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
    });
    if (!notification) {
      throw new NotFoundException('Notifikasi tidak ditemukan');
    }
    const updated = await this.prisma.notification.update({
      where: { id: notification.id },
      data: { isRead: true },
    });
    return { data: this.mapNotification(updated) };
  }

  async markAllRead(userId: string) {
    const updated = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { data: { updated: updated.count } };
  }

  private mapNotification(notification: NotificationPayload) {
    const data = (notification.data ?? null) as NotificationData;
    return {
      id: notification.id,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      data,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
      shopId: notification.shopId,
      orderId: data?.orderId ?? null,
      orderCode: data?.orderCode ?? null,
      conversationId: data?.conversationId ?? null,
    };
  }
}
