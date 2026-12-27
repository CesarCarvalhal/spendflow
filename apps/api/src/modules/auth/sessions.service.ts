import { Injectable } from '@nestjs/common';
import { effectivePermissions, type GrantablePermission } from '@spendflow/shared';
import { PrismaService } from '../../database/prisma.service.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Principal } from './principal.js';
import { hashToken, newToken } from './secrets.js';

const HOUR_MS = 60 * 60 * 1000;
export const SESSION_MAX_AGE_MS = 7 * 24 * HOUR_MS;
const IDLE_LIMIT_MS = 12 * HOUR_MS;
/** Avoids one write per request. */
const TOUCH_EVERY_MS = 60 * 1000;

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly db: TenantDb,
  ) {}

  /** Reads role and permissions on every request, so changes apply at once. */
  async resolve(token: string, requestId: string): Promise<Principal | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    const now = Date.now();
    if (!session || session.expiresAt.getTime() <= now) return null;
    const idleMs = now - session.lastUsedAt.getTime();
    if (idleMs > IDLE_LIMIT_MS) return null;

    const { id: sessionId, tenantId, userId } = session;
    const membership = await this.db.run(tenantId, (tx) =>
      tx.membership.findUnique({
        where: { tenantId_userId: { tenantId, userId }, status: 'ACTIVE' },
        select: { role: true, permissions: { select: { permission: true } } },
      }),
    );
    if (!membership) return null;

    if (idleMs > TOUCH_EVERY_MS) {
      // updateMany: the session may have been closed in the meantime.
      await this.prisma.session.updateMany({
        where: { id: sessionId },
        data: { lastUsedAt: new Date(now) },
      });
    }
    // The database only accepts grantable permissions in this table.
    const granted = membership.permissions.map((p) => p.permission as GrantablePermission);
    return {
      sessionId,
      tenantId,
      userId,
      role: membership.role,
      permissions: effectivePermissions(membership.role, granted),
      requestId,
      isDemo: session.isDemo,
    };
  }

  /**
   * `tx` must belong to `tenantId`. Returns the token for the cookie; only its hash is stored.
   * With `demoExpiresAt` it is a demo session, which ends with its company.
   */
  async open(
    tx: TenantTx,
    tenantId: string,
    userId: string,
    demoExpiresAt?: Date,
  ): Promise<string> {
    const token = newToken();
    const now = new Date();
    await tx.session.deleteMany({ where: { userId, expiresAt: { lte: now } } });
    await tx.session.create({
      data: {
        tokenHash: hashToken(token),
        tenantId,
        userId,
        isDemo: demoExpiresAt !== undefined,
        expiresAt: demoExpiresAt ?? new Date(now.getTime() + SESSION_MAX_AGE_MS),
      },
    });
    await tx.membership.update({
      where: { tenantId_userId: { tenantId, userId } },
      data: { lastAccessAt: now },
    });
    return token;
  }

  async close(sessionId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { id: sessionId } });
  }

  /** Signs a person out of one company; their other companies are not affected. */
  async closeAll(tx: TenantTx, tenantId: string, userId: string): Promise<void> {
    await tx.session.deleteMany({ where: { tenantId, userId } });
  }
}
