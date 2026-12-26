import { Injectable } from '@nestjs/common';
import { notFound } from '../../common/errors.js';
import { type Page, pageArgs, toPage } from '../../common/pagination.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { NotificationType } from '../../generated/prisma/enums.js';
import type { Principal } from '../auth/principal.js';
import type { NotificationDto, NotificationsQuery } from './notifications.dto.js';

/** Everyone reads and marks only their own, inside the active company. */
@Injectable()
export class NotificationsService {
  constructor(private readonly db: TenantDb) {}

  /** Runs inside the transaction of what happened. Never tells people about their own actions. */
  async notify(
    tx: TenantTx,
    actor: Principal,
    userIds: string[],
    about: { type: NotificationType; data: Prisma.InputJsonObject } & (
      { requestId: string } | { budgetId: string }
    ),
  ): Promise<void> {
    const { tenantId } = actor;
    const recipients = new Set(userIds.filter((userId) => userId !== actor.userId));
    await tx.notification.createMany({
      data: [...recipients].map((userId) => ({ ...about, tenantId, userId })),
    });
  }

  list({ tenantId, userId }: Principal, query: NotificationsQuery): Promise<Page<NotificationDto>> {
    const where = { tenantId, userId, ...(query.unread && { readAt: null }) };
    return this.db.run(tenantId, async (tx) => {
      const total = await tx.notification.count({ where });
      const rows = await tx.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...pageArgs(query),
      });
      return toPage(
        rows.map((row) => ({
          id: row.id,
          type: row.type,
          requestId: row.requestId,
          budgetId: row.budgetId,
          data: row.data as unknown as NotificationDto['data'],
          isRead: row.readAt !== null,
          createdAt: row.createdAt.toISOString(),
        })),
        total,
        query,
      );
    });
  }

  countUnread({ tenantId, userId }: Principal): Promise<number> {
    return this.db.run(tenantId, (tx) =>
      tx.notification.count({ where: { tenantId, userId, readAt: null } }),
    );
  }

  markRead({ tenantId, userId }: Principal, id: string): Promise<void> {
    return this.db.run(tenantId, async (tx) => {
      const where = { tenantId, userId, id };
      if ((await tx.notification.count({ where })) === 0) throw notFound();
      await tx.notification.updateMany({
        where: { ...where, readAt: null },
        data: { readAt: new Date() },
      });
    });
  }

  async markAllRead({ tenantId, userId }: Principal): Promise<void> {
    await this.db.run(tenantId, (tx) =>
      tx.notification.updateMany({
        where: { tenantId, userId, readAt: null },
        data: { readAt: new Date() },
      }),
    );
  }
}
