import { Injectable } from '@nestjs/common';
import { type Page, pageArgs, toPage } from '../../common/pagination.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { RequestStatus } from '../../generated/prisma/enums.js';
import type { Principal } from '../auth/principal.js';
import type { AuditEventDto, AuditQuery } from './audit.dto.js';

type Actor = Pick<Principal, 'tenantId' | 'userId'> & Partial<Pick<Principal, 'requestId'>>;

interface AuditEntry {
  action: string;
  entityType:
    'user' | 'team' | 'category' | 'organization' | 'request' | 'budget' | 'form' | 'approval_rule';
  entityId: string;
  /** Both sides of a request transition. Creating it has no earlier status. */
  fromStatus?: RequestStatus;
  toStatus?: RequestStatus;
  commentId?: string;
  /** What changed. Never secrets, emails or comment texts. */
  data?: Prisma.InputJsonObject;
}

@Injectable()
export class AuditService {
  constructor(private readonly db: TenantDb) {}

  /** Runs inside the transaction of the change, so there is never one without the other. */
  async record(tx: TenantTx, actor: Actor, entry: AuditEntry): Promise<void> {
    await tx.auditEvent.create({
      data: {
        ...entry,
        tenantId: actor.tenantId,
        actorId: actor.userId,
        requestIdHttp: actor.requestId,
      },
    });
  }

  list({ tenantId }: Principal, query: AuditQuery): Promise<Page<AuditEventDto>> {
    const { actorId, action, entityType, entityId, from, to } = query;
    const where: Prisma.AuditEventWhereInput = {
      tenantId,
      actorId,
      action,
      entityType,
      entityId,
      createdAt: { gte: from, lt: to },
    };
    return this.db.run(tenantId, async (tx) => {
      const total = await tx.auditEvent.count({ where });
      const events = await tx.auditEvent.findMany({
        where,
        include: {
          actor: { select: { userId: true, name: true } },
          comment: { select: { body: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...pageArgs(query),
      });
      return toPage(
        events.map((event) => ({
          id: event.id,
          action: event.action,
          entityType: event.entityType,
          entityId: event.entityId,
          actor: event.actor && { id: event.actor.userId, name: event.actor.name },
          fromStatus: event.fromStatus,
          toStatus: event.toStatus,
          comment: event.comment?.body ?? null,
          data: event.data as Record<string, unknown>,
          createdAt: event.createdAt.toISOString(),
        })),
        total,
        query,
      );
    });
  }
}
