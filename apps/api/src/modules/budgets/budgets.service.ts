import { Injectable } from '@nestjs/common';
import type { Permission } from '@spendflow/shared';
import { toDay } from '../../common/dates.js';
import { toRef } from '../../common/dto.js';
import { AppError, notFound } from '../../common/errors.js';
import { toMinor } from '../../common/money.js';
import { type Page, type PageQuery, pageArgs, toPage } from '../../common/pagination.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Budget, Prisma } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/principal.js';
import { BudgetLedgerService } from './budget-ledger.service.js';
import { budgetTotals, reachedThreshold } from './budget-totals.js';
import type {
  BudgetBreakdownDto,
  BudgetCommitmentDto,
  BudgetDto,
  BudgetEntryDto,
  BudgetsOverviewDto,
  BudgetsQuery,
  CreateBudgetDto,
  UpdateBudgetDto,
} from './budgets.dto.js';

const SEES_ALL_BUDGETS: Permission[] = ['finance.review', 'budgets.manage'];
const seesAll = ({ permissions }: Principal) =>
  SEES_ALL_BUDGETS.some((permission) => permissions.has(permission));

const includeFor = ({ userId }: Principal) =>
  ({
    team: {
      select: {
        id: true,
        name: true,
        members: { where: { userId, isManager: true }, select: { userId: true } },
      },
    },
  }) satisfies Prisma.BudgetInclude;
type BudgetRow = Prisma.BudgetGetPayload<{ include: ReturnType<typeof includeFor> }>;

/** Everyone sees the totals of their teams; finance and admins, those of the whole company. */
function visibleBudgets(user: Principal): Prisma.BudgetWhereInput {
  const { tenantId, userId } = user;
  return { tenantId, ...(!seesAll(user) && { team: { members: { some: { userId } } } }) };
}

const canSeeDetails = (user: Principal, { team }: BudgetRow): boolean =>
  seesAll(user) || team.members.length > 0;

const inEffect = (day: string): Prisma.BudgetWhereInput => ({
  startsOn: { lte: new Date(day) },
  endsOn: { gte: new Date(day) },
});

@Injectable()
export class BudgetsService {
  constructor(
    private readonly db: TenantDb,
    private readonly ledger: BudgetLedgerService,
    private readonly audit: AuditService,
  ) {}

  list(user: Principal, query: BudgetsQuery): Promise<Page<BudgetDto>> {
    const { teamId, on } = query;
    const where = { ...visibleBudgets(user), teamId, ...(on && inEffect(on)) };
    return this.db.run(user.tenantId, async (tx) => {
      const total = await tx.budget.count({ where });
      const rows = await tx.budget.findMany({
        where,
        include: includeFor(user),
        orderBy: [{ startsOn: 'desc' }, { team: { name: 'asc' } }, { id: 'asc' }],
        ...pageArgs(query),
      });
      return toPage(await this.toDtos(tx, user, rows), total, query);
    });
  }

  get(user: Principal, id: string): Promise<BudgetDto> {
    return this.db.run(user.tenantId, (tx) => this.find(tx, user, id));
  }

  canSee(tx: TenantTx, user: Principal, id: string): Promise<boolean> {
    return tx.budget.count({ where: { ...visibleBudgets(user), id } }).then((count) => count > 0);
  }

  /** The whole company on one day. A team has one budget at most for each day. */
  overview(user: Principal, on = toDay(new Date())): Promise<BudgetsOverviewDto> {
    const { tenantId } = user;
    return this.db.run(tenantId, async (tx) => {
      const rows = await tx.budget.findMany({
        where: { tenantId, ...inEffect(on) },
        include: includeFor(user),
      });
      const budgets = await this.toDtos(tx, user, rows);
      const sum = (key: 'amountMinor' | 'committedMinor' | 'consumedMinor' | 'pendingMinor') =>
        budgets.reduce((total, budget) => total + budget[key], 0);
      const amountMinor = sum('amountMinor');
      return {
        on,
        budgets: budgets.length,
        amountMinor,
        pendingMinor: sum('pendingMinor'),
        ...budgetTotals(amountMinor, [
          { type: 'COMMIT', amountMinor: sum('committedMinor') },
          { type: 'CONSUME', amountMinor: sum('consumedMinor') },
        ]),
      };
    });
  }

  entries(user: Principal, id: string, query: PageQuery): Promise<Page<BudgetEntryDto>> {
    const { tenantId } = user;
    return this.db.run(tenantId, async (tx) => {
      await this.assertDetails(tx, user, id);
      const where = { tenantId, budgetId: id };
      const total = await tx.budgetEntry.count({ where });
      const rows = await tx.budgetEntry.findMany({
        where,
        include: {
          request: { select: { id: true, number: true, title: true } },
          actor: { select: { userId: true, name: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...pageArgs(query),
      });
      return toPage(
        rows.map((row) => ({
          id: row.id,
          type: row.type,
          amountMinor: toMinor(row.amountMinor),
          request: row.request,
          actor: { id: row.actor.userId, name: row.actor.name },
          createdAt: row.createdAt.toISOString(),
        })),
        total,
        query,
      );
    });
  }

  breakdown(user: Principal, id: string): Promise<BudgetBreakdownDto> {
    const { tenantId } = user;
    return this.db.run(tenantId, async (tx) => {
      await this.assertDetails(tx, user, id);
      const rows = await tx.$queryRaw<
        { month: string; category_id: string; category: string; consumed: bigint }[]
      >`
        SELECT to_char(r.spend_date, 'YYYY-MM') AS month, c.id AS category_id, c.name AS category,
          sum(e.amount_minor)::bigint AS consumed
        FROM budget_entries e
        JOIN requests r ON r.tenant_id = e.tenant_id AND r.id = e.request_id
        JOIN categories c ON c.tenant_id = r.tenant_id AND c.id = r.category_id
        WHERE e.tenant_id = ${tenantId}::uuid AND e.budget_id = ${id}::uuid AND e.type = 'CONSUME'
        GROUP BY 1, 2, 3
        ORDER BY 1, 3`;
      const months = new Map<string, number>();
      const categories = new Map<string, BudgetBreakdownDto['byCategory'][number]>();
      for (const { month, category_id, category, consumed } of rows) {
        const minor = toMinor(consumed);
        months.set(month, (months.get(month) ?? 0) + minor);
        const previous = categories.get(category_id)?.consumedMinor ?? 0;
        categories.set(category_id, {
          category: { id: category_id, name: category },
          consumedMinor: previous + minor,
        });
      }
      return {
        byMonth: [...months].map(([month, consumedMinor]) => ({ month, consumedMinor })),
        byCategory: [...categories.values()].sort((a, b) => b.consumedMinor - a.consumedMinor),
      };
    });
  }

  /** Approved purchases that still hold money, the oldest first. */
  commitments(user: Principal, id: string, query: PageQuery): Promise<Page<BudgetCommitmentDto>> {
    const { tenantId } = user;
    const { skip, take } = pageArgs(query);
    return this.db.run(tenantId, async (tx) => {
      await this.assertDetails(tx, user, id);
      const rows = await tx.$queryRaw<{ purchase_id: string; left: bigint }[]>`
        SELECT purchase_id,
          sum(CASE type WHEN 'COMMIT' THEN amount_minor ELSE -amount_minor END)::bigint AS left
        FROM budget_entries
        WHERE tenant_id = ${tenantId}::uuid AND budget_id = ${id}::uuid AND purchase_id IS NOT NULL
        GROUP BY purchase_id
        HAVING sum(CASE type WHEN 'COMMIT' THEN amount_minor ELSE -amount_minor END) > 0
        ORDER BY min(created_at), purchase_id`;
      const page = rows.slice(skip, skip + take);
      const purchases = await tx.request.findMany({
        where: { tenantId, id: { in: page.map(({ purchase_id }) => purchase_id) } },
      });
      const items = page.flatMap(({ purchase_id, left }) => {
        const purchase = purchases.find(({ id }) => id === purchase_id);
        if (!purchase) return [];
        const { id, number, title, supplier, spendDate, amountMinor } = purchase;
        return {
          id,
          number,
          title,
          supplier,
          spendDate: toDay(spendDate),
          amountMinor: Number(amountMinor),
          committedMinor: toMinor(left),
        };
      });
      return toPage(items, rows.length, query);
    });
  }

  create(user: Principal, input: CreateBudgetDto): Promise<BudgetDto> {
    const { tenantId } = user;
    const { teamId, name, startsOn, endsOn, amountMinor } = input;
    return this.db.run(tenantId, async (tx) => {
      const team = await this.lockTeam(tx, tenantId, teamId);
      if (!team || team.archived_at) {
        throw new AppError('VALIDATION_ERROR', 'The team is not available.', [
          { path: 'teamId', code: 'notAvailable' },
        ]);
      }
      await this.assertPeriod(tx, { tenantId, teamId, startsOn, endsOn });
      const { id } = await tx.budget.create({
        data: {
          tenantId,
          teamId,
          name,
          startsOn: new Date(startsOn),
          endsOn: new Date(endsOn),
          amountMinor,
        },
      });
      await this.record(tx, user, 'budget.created', id, {
        teamId,
        name,
        startsOn,
        endsOn,
        amountMinor,
      });
      return this.find(tx, user, id);
    });
  }

  update(user: Principal, id: string, input: UpdateBudgetDto): Promise<BudgetDto> {
    const { tenantId } = user;
    return this.db.run(tenantId, async (tx) => {
      const budget = await this.lock(tx, tenantId, id);
      const before = {
        name: budget.name,
        startsOn: toDay(budget.startsOn),
        endsOn: toDay(budget.endsOn),
        amountMinor: toMinor(budget.amountMinor),
      };
      const after = {
        name: input.name ?? before.name,
        startsOn: input.startsOn ?? before.startsOn,
        endsOn: input.endsOn ?? before.endsOn,
        amountMinor: input.amountMinor ?? before.amountMinor,
      };
      const sums = (await this.ledger.sumEntries(tx, tenantId, [id])).get(id) ?? [];
      if (after.startsOn !== before.startsOn || after.endsOn !== before.endsOn) {
        if (sums.length > 0) throw inUse('The period of a budget with entries cannot change.');
        await this.assertPeriod(tx, { ...after, tenantId, teamId: budget.teamId, id });
      }
      const { availableMinor } = budgetTotals(after.amountMinor, sums);
      // It can always grow, even when that is not enough to cover an overrun.
      if (after.amountMinor < before.amountMinor && availableMinor < 0) {
        throw inUse('The amount cannot be lower than what is already committed and consumed.');
      }
      await tx.budget.update({
        where: { tenantId_id: { tenantId, id } },
        data: { ...after, startsOn: new Date(after.startsOn), endsOn: new Date(after.endsOn) },
      });
      await this.record(tx, user, 'budget.updated', id, { from: before, to: after });
      return this.find(tx, user, id);
    });
  }

  remove(user: Principal, id: string): Promise<void> {
    const { tenantId } = user;
    return this.db.run(tenantId, async (tx) => {
      const { name, teamId } = await this.lock(tx, tenantId, id);
      if ((await tx.budgetEntry.count({ where: { tenantId, budgetId: id } })) > 0) {
        throw inUse('A budget with entries cannot be deleted.');
      }
      await tx.budget.delete({ where: { tenantId_id: { tenantId, id } } });
      await this.record(tx, user, 'budget.deleted', id, { name, teamId });
    });
  }

  private async find(tx: TenantTx, user: Principal, id: string): Promise<BudgetDto> {
    const row = await tx.budget.findFirst({
      where: { ...visibleBudgets(user), id },
      include: includeFor(user),
    });
    const [budget] = row ? await this.toDtos(tx, user, [row]) : [];
    if (!budget) throw notFound();
    return budget;
  }

  /** Members see the totals; who spent what is for managers and finance. */
  private async assertDetails(tx: TenantTx, user: Principal, id: string): Promise<void> {
    const row = await tx.budget.findFirst({
      where: { ...visibleBudgets(user), id },
      include: includeFor(user),
    });
    if (!row) throw notFound();
    if (!canSeeDetails(user, row)) throw new AppError('FORBIDDEN', 'Only the totals are visible.');
  }

  /** Always the team before its budget. Whoever creates or moves a budget of the team waits. */
  private async lock(tx: TenantTx, tenantId: string, id: string): Promise<Budget> {
    const where = { tenantId_id: { tenantId, id } };
    const budget = await tx.budget.findUnique({ where });
    if (!budget) throw notFound();
    await this.lockTeam(tx, tenantId, budget.teamId);
    const rows = await tx.$queryRaw<unknown[]>`
      SELECT 1 FROM budgets WHERE tenant_id = ${tenantId}::uuid AND id = ${id}::uuid FOR UPDATE`;
    if (rows.length === 0) throw notFound();
    return tx.budget.findUniqueOrThrow({ where });
  }

  private async lockTeam(tx: TenantTx, tenantId: string, teamId: string) {
    const [team] = await tx.$queryRaw<{ archived_at: Date | null }[]>`
      SELECT archived_at FROM teams
      WHERE tenant_id = ${tenantId}::uuid AND id = ${teamId}::uuid FOR NO KEY UPDATE`;
    return team;
  }

  /** The database also rejects an overlap; this one can explain it. */
  private async assertPeriod(
    tx: TenantTx,
    budget: { tenantId: string; teamId: string; startsOn: string; endsOn: string; id?: string },
  ): Promise<void> {
    const { tenantId, teamId, startsOn, endsOn, id } = budget;
    if (endsOn < startsOn) {
      throw new AppError('VALIDATION_ERROR', 'The period ends before it starts.', [
        { path: 'endsOn', code: 'beforeStart' },
      ]);
    }
    const overlaps = await tx.budget.count({
      where: {
        tenantId,
        teamId,
        id: { not: id },
        startsOn: { lte: new Date(endsOn) },
        endsOn: { gte: new Date(startsOn) },
      },
    });
    if (overlaps > 0) throw new AppError('BUDGET_OVERLAP', 'The team has a budget for those days.');
  }

  private record(
    tx: TenantTx,
    user: Principal,
    action: string,
    entityId: string,
    data: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record(tx, user, { action, entityType: 'budget', entityId, data });
  }

  /** The same few queries for one budget or for a whole page. */
  private async toDtos(tx: TenantTx, user: Principal, rows: BudgetRow[]): Promise<BudgetDto[]> {
    const { tenantId } = user;
    const ids = rows.map(({ id }) => id);
    const { budgetAlertThresholds } = await tx.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { budgetAlertThresholds: true },
    });
    const sums = await this.ledger.sumEntries(tx, tenantId, ids);
    const pending = await tx.$queryRaw<{ id: string; pending: bigint }[]>`
      SELECT b.id, sum(r.amount_minor)::bigint AS pending
      FROM budgets b
      JOIN requests r ON r.tenant_id = b.tenant_id AND r.team_id = b.team_id
        AND r.spend_date BETWEEN b.starts_on AND b.ends_on
      WHERE b.tenant_id = ${tenantId}::uuid AND b.id = ANY(${ids}::uuid[])
        AND r.status = 'PENDING_APPROVAL' AND r.purchase_id IS NULL
      GROUP BY b.id`;
    return rows.map((row) => {
      const amountMinor = toMinor(row.amountMinor);
      const totals = budgetTotals(amountMinor, sums.get(row.id) ?? []);
      return {
        ...toRef(row),
        team: toRef(row.team),
        startsOn: toDay(row.startsOn),
        endsOn: toDay(row.endsOn),
        amountMinor,
        ...totals,
        pendingMinor: Number(pending.find(({ id }) => id === row.id)?.pending ?? 0),
        reachedThreshold: reachedThreshold(
          budgetAlertThresholds,
          amountMinor,
          totals.consumedMinor,
        ),
        canSeeDetails: canSeeDetails(user, row),
      };
    });
  }
}

const inUse = (message: string) => new AppError('BUDGET_IN_USE', message);
