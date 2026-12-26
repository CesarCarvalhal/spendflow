import { Injectable } from '@nestjs/common';
import type { Permission } from '@spendflow/shared';
import { toRef } from '../../common/dto.js';
import { AppError, notFound } from '../../common/errors.js';
import { type Page, pageArgs, toPage } from '../../common/pagination.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/principal.js';
import { lockMembership } from './locks.js';
import type { TeamDto, TeamsQuery } from './teams.dto.js';

const SEES_ALL_TEAMS: Permission[] = ['org.manage', 'finance.review', 'budgets.manage'];

const include = {
  members: {
    where: { membership: { status: { not: 'DISABLED' } } },
    include: { membership: { select: { name: true, email: true, role: true } } },
    orderBy: [{ isManager: 'desc' }, { membership: { name: 'asc' } }],
  },
} satisfies Prisma.TeamInclude;

const toTeamDto = (team: Prisma.TeamGetPayload<{ include: typeof include }>): TeamDto => ({
  ...toRef(team),
  isArchived: team.archivedAt !== null,
  members: team.members.map(({ userId, isManager, membership }) => ({
    id: userId,
    ...membership,
    isManager,
  })),
});

@Injectable()
export class TeamsService {
  constructor(
    private readonly db: TenantDb,
    private readonly audit: AuditService,
  ) {}

  list(actor: Principal, query: TeamsQuery): Promise<Page<TeamDto>> {
    const { tenantId } = actor;
    const where: Prisma.TeamWhereInput = {
      ...this.visibleTo(actor),
      ...(!query.includeArchived && { archivedAt: null }),
    };
    return this.db.run(tenantId, async (tx) => {
      const total = await tx.team.count({ where });
      const teams = await tx.team.findMany({
        where,
        include,
        orderBy: { name: 'asc' },
        ...pageArgs(query),
      });
      return toPage(teams.map(toTeamDto), total, query);
    });
  }

  get(actor: Principal, id: string): Promise<TeamDto> {
    return this.db.run(actor.tenantId, (tx) => this.find(tx, { ...this.visibleTo(actor), id }));
  }

  create(actor: Principal, name: string): Promise<TeamDto> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      const team = await tx.team.create({ data: { tenantId, name }, include });
      await this.record(tx, actor, 'team.created', team.id, { name });
      return toTeamDto(team);
    });
  }

  rename(actor: Principal, id: string, name: string): Promise<TeamDto> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      const before = await this.find(tx, { tenantId, id });
      if (before.name === name) return before;
      await tx.team.update({ where: { tenantId_id: { tenantId, id } }, data: { name } });
      await this.record(tx, actor, 'team.renamed', id, { from: before.name, to: name });
      return { ...before, name };
    });
  }

  setArchived(actor: Principal, id: string, isArchived: boolean): Promise<TeamDto> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      const before = await this.find(tx, { tenantId, id });
      if (before.isArchived === isArchived) return before;
      await tx.team.update({
        where: { tenantId_id: { tenantId, id } },
        data: { archivedAt: isArchived ? new Date() : null },
      });
      await this.record(tx, actor, isArchived ? 'team.archived' : 'team.unarchived', id);
      return { ...before, isArchived };
    });
  }

  setMember(
    actor: Principal,
    teamId: string,
    userId: string,
    isManager: boolean,
  ): Promise<TeamDto> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      await this.find(tx, { tenantId, id: teamId });
      await lockMembership(tx, tenantId, userId);
      const membership = await tx.membership.findUnique({
        where: { tenantId_userId: { tenantId, userId }, status: { not: 'DISABLED' } },
      });
      if (!membership) throw notFound();
      if (isManager && membership.role === 'EMPLOYEE') {
        throw new AppError('VALIDATION_ERROR', 'An employee cannot lead a team.', [
          { path: 'isManager', code: 'roleCannotManage' },
        ]);
      }
      await tx.teamMember.upsert({
        where: { tenantId_teamId_userId: { tenantId, teamId, userId } },
        create: { tenantId, teamId, userId, isManager },
        update: { isManager },
      });
      await this.record(tx, actor, 'team.member_set', teamId, { userId, isManager });
      return this.find(tx, { tenantId, id: teamId });
    });
  }

  removeMember(actor: Principal, teamId: string, userId: string): Promise<TeamDto> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      const { count } = await tx.teamMember.deleteMany({ where: { tenantId, teamId, userId } });
      if (count === 0) throw notFound();
      await this.record(tx, actor, 'team.member_removed', teamId, { userId });
      return this.find(tx, { tenantId, id: teamId });
    });
  }

  private visibleTo({ tenantId, userId, permissions }: Principal): Prisma.TeamWhereInput {
    if (permissions.has('org.manage')) return { tenantId };
    const seesAll = SEES_ALL_TEAMS.some((permission) => permissions.has(permission));
    return { tenantId, archivedAt: null, ...(!seesAll && { members: { some: { userId } } }) };
  }

  private async find(tx: TenantTx, where: Prisma.TeamWhereInput): Promise<TeamDto> {
    const team = await tx.team.findFirst({ where, include });
    if (!team) throw notFound();
    return toTeamDto(team);
  }

  private record(
    tx: TenantTx,
    actor: Principal,
    action: string,
    entityId: string,
    data?: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record(tx, actor, { action, entityType: 'team', entityId, data });
  }
}
