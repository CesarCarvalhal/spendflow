import { Injectable } from '@nestjs/common';
import { AppError, notFound } from '../../common/errors.js';
import { toRef } from '../../common/dto.js';
import { PrismaService } from '../../database/prisma.service.js';
import { TenantDb } from '../../database/tenant-db.js';
import { AuditService } from '../audit/audit.service.js';
import { AccountsService } from './accounts.service.js';
import type { CredentialTokenDto, SessionDto } from './auth.dto.js';
import type { Principal } from './principal.js';
import { hashPassword, hashToken, verifyPassword } from './secrets.js';
import { SessionsService } from './sessions.service.js';

const invalidCredentials = () =>
  new AppError('INVALID_CREDENTIALS', 'The email or the password is not correct.');
const tokenExpired = () => new AppError('TOKEN_EXPIRED', 'The link has expired or was used.');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly db: TenantDb,
    private readonly sessions: SessionsService,
    private readonly accounts: AccountsService,
    private readonly audit: AuditService,
  ) {}

  /** Enters the last company the person used. Every failure looks the same from outside. */
  async login(email: string, password: string): Promise<string> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    const isValid = await verifyPassword(password, user?.passwordHash ?? null);
    if (!user || !isValid) throw invalidCredentials();

    const memberships = await this.accounts.listMemberships(user.id);
    const last = memberships.find(({ status }) => status === 'ACTIVE');
    if (!last) throw invalidCredentials();
    return this.db.run(last.tenant.id, (tx) => this.sessions.open(tx, last.tenant.id, user.id));
  }

  async getSession({ tenantId, userId, permissions }: Principal): Promise<SessionDto> {
    const [membership, memberships] = await Promise.all([
      this.db.run(tenantId, (tx) =>
        tx.membership.findUniqueOrThrow({
          where: { tenantId_userId: { tenantId, userId } },
          include: {
            tenant: true,
            teams: {
              where: { team: { archivedAt: null } },
              include: { team: true },
              orderBy: { team: { name: 'asc' } },
            },
          },
        }),
      ),
      this.accounts.listMemberships(userId),
    ]);
    return {
      user: { id: userId, name: membership.name, email: membership.email },
      role: membership.role,
      permissions: [...permissions],
      organization: { ...toRef(membership.tenant), currency: membership.tenant.currency },
      organizations: memberships
        .filter(({ status }) => status === 'ACTIVE')
        .map(({ tenant }) => toRef(tenant))
        .sort((a, b) => a.name.localeCompare(b.name)),
      teams: membership.teams.map(({ team, isManager }) => ({ ...toRef(team), isManager })),
    };
  }

  /** The id comes from the client, so nothing changes until the membership is confirmed. */
  switchOrganization(principal: Principal, tenantId: string): Promise<string> {
    const { userId, sessionId } = principal;
    return this.db.run(tenantId, async (tx) => {
      const membership = await tx.membership.findUnique({
        where: { tenantId_userId: { tenantId, userId }, status: 'ACTIVE' },
      });
      if (!membership) throw notFound();
      await tx.session.deleteMany({ where: { id: sessionId } });
      return this.sessions.open(tx, tenantId, userId);
    });
  }

  async changePassword(principal: Principal, current: string, next: string): Promise<void> {
    const { tenantId, userId, sessionId } = principal;
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await verifyPassword(current, user.passwordHash))) throw invalidCredentials();
    const passwordHash = await hashPassword(next);
    await this.db.run(tenantId, async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      await tx.session.deleteMany({ where: { userId, id: { not: sessionId } } });
      await this.accounts.revokeLinks(tx, { userId, purpose: 'RESET' });
    });
  }

  async verifyToken(token: string): Promise<CredentialTokenDto> {
    const { purpose, tenantId, user } = await this.findToken(token);
    const tenant = await this.db.run(tenantId, (tx) =>
      tx.tenant.findUniqueOrThrow({ where: { id: tenantId } }),
    );
    return {
      purpose,
      email: user.email,
      organizationName: tenant.name,
      hasPassword: purpose === 'INVITE' && user.passwordHash !== null,
    };
  }

  /** Joins a company or sets a new password, and signs in. */
  async acceptToken(token: string, password: string): Promise<string> {
    const { id, purpose, tenantId, userId, user } = await this.findToken(token);
    const keepsPassword = purpose === 'INVITE' && user.passwordHash !== null;
    if (keepsPassword && !(await verifyPassword(password, user.passwordHash))) {
      throw invalidCredentials();
    }
    if (purpose === 'RESET') await this.accounts.assertOnlyBelongsTo(tenantId, userId);
    const passwordHash = keepsPassword ? user.passwordHash : await hashPassword(password);

    return this.db.run(tenantId, async (tx) => {
      const used = await tx.credentialToken.updateMany({
        where: { id, usedAt: null },
        data: { usedAt: new Date() },
      });
      // Someone else may have used it, or set the password, since it was read.
      const saved = await tx.user.updateMany({
        where: { id: userId, passwordHash: user.passwordHash },
        data: { passwordHash },
      });
      const membership = await tx.membership.updateMany({
        where: { tenantId, userId, status: purpose === 'INVITE' ? 'INVITED' : 'ACTIVE' },
        data: { status: 'ACTIVE' },
      });
      if (used.count + saved.count + membership.count !== 3) throw tokenExpired();

      // A password link from the first company must not open the second one.
      await this.accounts.revokeLinks(tx, { userId, purpose: 'RESET' });
      if (purpose === 'RESET') await tx.session.deleteMany({ where: { userId } });
      await this.audit.record(
        tx,
        { tenantId, userId },
        {
          action: purpose === 'INVITE' ? 'user.joined' : 'user.password_reset',
          entityType: 'user',
          entityId: userId,
        },
      );
      return this.sessions.open(tx, tenantId, userId);
    });
  }

  private async findToken(token: string) {
    const found = await this.prisma.credentialToken.findUnique({
      where: { tokenHash: hashToken(token), usedAt: null, expiresAt: { gt: new Date() } },
    });
    if (!found) throw tokenExpired();
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: found.userId } });
    return { ...found, user };
  }
}
