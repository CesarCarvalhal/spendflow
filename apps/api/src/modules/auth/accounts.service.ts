import { Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors.js';
import { Env } from '../../config/env.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { TenantTx } from '../../database/tenant-db.js';
import type { CredentialTokenPurpose, MembershipStatus } from '../../generated/prisma/enums.js';
import { hashToken, newToken } from './secrets.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const LINK_LIFETIME_MS: Record<CredentialTokenPurpose, number> = {
  INVITE: 7 * DAY_MS,
  RESET: DAY_MS,
};

/** The account a person shares between companies. The only door to it for other modules. */
@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly env: Env,
  ) {}

  /** Never tells the caller whether the account already existed. */
  async findOrCreate(tx: TenantTx, email: string): Promise<string> {
    const { id } = await tx.user.upsert({ where: { email }, create: { email }, update: {} });
    return id;
  }

  /** The companies of one person. This is the only query that runs outside a single tenant. */
  listMemberships(userId: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`;
      return tx.membership.findMany({
        where: { userId },
        select: { status: true, lastAccessAt: true, tenant: { select: { id: true, name: true } } },
        orderBy: { lastAccessAt: { sort: 'desc', nulls: 'last' } },
      });
    });
  }

  /**
   * A password link would open the other companies too. Being disabled there also counts:
   * they could enable the person again.
   */
  async assertOnlyBelongsTo(tenantId: string, userId: string): Promise<void> {
    const memberships = await this.listMemberships(userId);
    const pending: MembershipStatus = 'INVITED';
    if (memberships.some(({ tenant, status }) => tenant.id !== tenantId && status !== pending)) {
      throw new AppError('ACCOUNT_SHARED', 'The person also belongs to another company.');
    }
  }

  /** Replaces any earlier link of the same person in this company. */
  async createLink(
    tx: TenantTx,
    tenantId: string,
    userId: string,
    purpose: CredentialTokenPurpose,
  ): Promise<string> {
    const token = newToken();
    await this.revokeLinks(tx, { tenantId, userId });
    await tx.credentialToken.create({
      data: {
        tokenHash: hashToken(token),
        tenantId,
        userId,
        purpose,
        expiresAt: new Date(Date.now() + LINK_LIFETIME_MS[purpose]),
      },
    });
    // Browsers do not send the fragment to any server, so the token stays out of the logs.
    return `${new URL(this.env.APP_URL).origin}/invite#${token}`;
  }

  async revokeLinks(
    tx: TenantTx,
    where: { userId: string; tenantId?: string; purpose?: CredentialTokenPurpose },
  ): Promise<void> {
    await tx.credentialToken.updateMany({
      where: { ...where, usedAt: null },
      data: { usedAt: new Date() },
    });
  }
}
