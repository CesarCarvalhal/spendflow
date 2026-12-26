import { Injectable } from '@nestjs/common';
import type { GrantablePermission, Role } from '@spendflow/shared';
import { toRef } from '../../common/dto.js';
import { AppError, notFound } from '../../common/errors.js';
import { type Page, pageArgs, toPage } from '../../common/pagination.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import { AccountsService } from '../auth/accounts.service.js';
import type { Principal } from '../auth/principal.js';
import { SessionsService } from '../auth/sessions.service.js';
import { lockMembership, lockTenant } from './locks.js';
import type {
  InvitedUserDto,
  InviteUserDto,
  UpdateUserDto,
  UserDto,
  UsersQuery,
} from './users.dto.js';

const include = {
  permissions: { select: { permission: true }, orderBy: { permission: 'asc' } },
  teams: {
    where: { team: { archivedAt: null } },
    select: { team: { select: { id: true, name: true } } },
    orderBy: { team: { name: 'asc' } },
  },
} satisfies Prisma.MembershipInclude;

type MembershipRow = Prisma.MembershipGetPayload<{ include: typeof include }>;

const toUserDto = (row: MembershipRow): UserDto => ({
  id: row.userId,
  name: row.name,
  email: row.email,
  role: row.role,
  status: row.status,
  grantedPermissions: row.permissions.map((p) => p.permission as GrantablePermission),
  teams: row.teams.map(({ team }) => toRef(team)),
});

@Injectable()
export class UsersService {
  constructor(
    private readonly db: TenantDb,
    private readonly accounts: AccountsService,
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
  ) {}

  list({ tenantId }: Principal, query: UsersQuery): Promise<Page<UserDto>> {
    const contains = query.search && { contains: query.search, mode: 'insensitive' as const };
    const where: Prisma.MembershipWhereInput = {
      tenantId,
      role: query.role,
      status: query.status,
      ...(contains && { OR: [{ name: contains }, { email: contains }] }),
    };
    return this.db.run(tenantId, async (tx) => {
      const total = await tx.membership.count({ where });
      const rows = await tx.membership.findMany({
        where,
        include,
        orderBy: [{ name: 'asc' }, { userId: 'asc' }],
        ...pageArgs(query),
      });
      return toPage(rows.map(toUserDto), total, query);
    });
  }

  get({ tenantId }: Principal, userId: string): Promise<UserDto> {
    return this.db.run(tenantId, async (tx) => toUserDto(await this.find(tx, tenantId, userId)));
  }

  invite(actor: Principal, { name, email, role }: InviteUserDto): Promise<InvitedUserDto> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      const userId = await this.accounts.findOrCreate(tx, email);
      const row = await tx.membership.create({
        data: { tenantId, userId, email, name, role },
        include,
      });
      await this.record(tx, actor, 'user.invited', userId, { role });
      const link = await this.accounts.createLink(tx, tenantId, userId, 'INVITE');
      return { user: toUserDto(row), link };
    });
  }

  update(actor: Principal, userId: string, { name, role }: UpdateUserDto): Promise<UserDto> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      await lockTenant(tx, tenantId);
      await lockMembership(tx, tenantId, userId);
      const before = await this.find(tx, tenantId, userId);
      if (role && role !== before.role) await this.changeRole(tx, actor, before, role);
      if (name && name !== before.name) {
        await tx.membership.update({
          where: { tenantId_userId: { tenantId, userId } },
          data: { name },
        });
        await this.record(tx, actor, 'user.renamed', userId);
      }
      return toUserDto(await this.find(tx, tenantId, userId));
    });
  }

  setPermissions(
    actor: Principal,
    userId: string,
    permissions: GrantablePermission[],
  ): Promise<UserDto> {
    const { tenantId } = actor;
    this.assertNotSelf(actor, userId);
    return this.db.run(tenantId, async (tx) => {
      await lockMembership(tx, tenantId, userId);
      const before = toUserDto(await this.find(tx, tenantId, userId)).grantedPermissions;
      const added = permissions.filter((permission) => !before.includes(permission));
      const removed = before.filter((permission) => !permissions.includes(permission));
      if (added.length + removed.length > 0) {
        await tx.userPermission.deleteMany({
          where: { tenantId, userId, permission: { in: removed } },
        });
        await tx.userPermission.createMany({
          data: added.map((permission) => ({
            tenantId,
            userId,
            permission,
            grantedById: actor.userId,
          })),
        });
        await this.sessions.closeAll(tx, tenantId, userId);
        await this.record(tx, actor, 'user.permissions_changed', userId, { added, removed });
      }
      return toUserDto(await this.find(tx, tenantId, userId));
    });
  }

  /** People without access yet get an invitation; the rest, a link to change the password. */
  async createCredentialLink(actor: Principal, userId: string): Promise<string> {
    const { tenantId } = actor;
    const { status } = await this.get(actor, userId);
    if (status === 'DISABLED') {
      throw new AppError('INVALID_TRANSITION', 'Enable the person first.');
    }
    const purpose = status === 'INVITED' ? 'INVITE' : 'RESET';
    if (purpose === 'RESET') await this.accounts.assertOnlyBelongsTo(tenantId, userId);
    return this.db.run(tenantId, async (tx) => {
      await lockMembership(tx, tenantId, userId);
      const current = await this.find(tx, tenantId, userId);
      if (current.status !== status) {
        throw new AppError('INVALID_TRANSITION', 'The person changed in the meantime.');
      }
      await this.record(tx, actor, 'user.link_created', userId, { purpose });
      return this.accounts.createLink(tx, tenantId, userId, purpose);
    });
  }

  disable(actor: Principal, userId: string): Promise<UserDto> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      await lockTenant(tx, tenantId);
      await lockMembership(tx, tenantId, userId);
      const before = await this.find(tx, tenantId, userId);
      if (before.status === 'DISABLED') return toUserDto(before);
      if (before.role === 'ADMIN') await this.assertAnotherAdmin(tx, tenantId, userId);
      const row = await tx.membership.update({
        where: { tenantId_userId: { tenantId, userId } },
        data: { status: 'DISABLED' },
        include,
      });
      await this.sessions.closeAll(tx, tenantId, userId);
      await this.accounts.revokeLinks(tx, { tenantId, userId });
      await this.record(tx, actor, 'user.disabled', userId);
      return toUserDto(row);
    });
  }

  enable(actor: Principal, userId: string): Promise<UserDto> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      await lockMembership(tx, tenantId, userId);
      const before = await this.find(tx, tenantId, userId);
      if (before.status !== 'DISABLED') return toUserDto(before);
      const row = await tx.membership.update({
        where: { tenantId_userId: { tenantId, userId } },
        // Someone who never accepted the invitation still has to.
        data: { status: before.lastAccessAt ? 'ACTIVE' : 'INVITED' },
        include,
      });
      await this.record(tx, actor, 'user.enabled', userId);
      return toUserDto(row);
    });
  }

  private async changeRole(
    tx: TenantTx,
    actor: Principal,
    before: MembershipRow,
    role: Role,
  ): Promise<void> {
    const { tenantId, userId } = before;
    this.assertNotSelf(actor, userId);
    if (before.role === 'ADMIN') await this.assertAnotherAdmin(tx, tenantId, userId);
    await tx.membership.update({
      where: { tenantId_userId: { tenantId, userId } },
      data: { role },
    });
    // An employee cannot lead teams.
    if (role === 'EMPLOYEE') {
      await tx.teamMember.updateMany({
        where: { tenantId, userId, isManager: true },
        data: { isManager: false },
      });
    }
    await this.sessions.closeAll(tx, tenantId, userId);
    await this.record(tx, actor, 'user.role_changed', userId, { from: before.role, to: role });
  }

  private async find(tx: TenantTx, tenantId: string, userId: string): Promise<MembershipRow> {
    const row = await tx.membership.findUnique({
      where: { tenantId_userId: { tenantId, userId } },
      include,
    });
    if (!row) throw notFound();
    return row;
  }

  private assertNotSelf(actor: Principal, userId: string): void {
    if (actor.userId === userId) {
      throw new AppError('FORBIDDEN', 'Nobody changes their own role or permissions.');
    }
  }

  private async assertAnotherAdmin(tx: TenantTx, tenantId: string, userId: string): Promise<void> {
    const others = await tx.membership.count({
      where: { tenantId, role: 'ADMIN', status: 'ACTIVE', userId: { not: userId } },
    });
    if (others === 0) throw new AppError('LAST_ADMIN', 'The company needs an active admin.');
  }

  private record(
    tx: TenantTx,
    actor: Principal,
    action: string,
    entityId: string,
    data?: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record(tx, actor, { action, entityType: 'user', entityId, data });
  }
}
