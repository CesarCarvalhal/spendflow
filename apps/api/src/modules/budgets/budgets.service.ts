import { Injectable } from '@nestjs/common';
import type { Permission } from '@spendflow/shared';
import { toDay } from '../../common/dates.js';
import { toRef } from '../../common/dto.js';
import { notFound } from '../../common/errors.js';
import { toMinor } from '../../common/money.js';
import { type Page, pageArgs, toPage } from '../../common/pagination.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Principal } from '../auth/principal.js';
import { budgetTotals } from './budget-totals.js';
import type { BudgetDto, BudgetImpactDto, BudgetsQuery } from './budgets.dto.js';

const SEES_ALL_BUDGETS: Permission[] = ['finance.review', 'budgets.manage'];

const include = { team: { select: { id: true, name: true } } } satisfies Prisma.BudgetInclude;
type BudgetRow = Prisma.BudgetGetPayload<{ include: typeof include }>;

/** Everyone sees the totals of their teams; finance and admins, those of the whole company. */
function visibleBudgets({ tenantId, userId, permissions }: Principal): Prisma.BudgetWhereInput {
  const seesAll = SEES_ALL_BUDGETS.some((permission) => permissions.has(permission));
  return { tenantId, ...(!seesAll && { team: { members: { some: { userId } } } }) };
}

/** Reading only: entries and changes arrive in phase 5. */
@Injectable()
export class BudgetsService {
  constructor(private readonly db: TenantDb) {}

  list(user: Principal, query: BudgetsQuery): Promise<Page<BudgetDto>> {
    const { teamId, on } = query;
    const day = on && new Date(on);
    const where: Prisma.BudgetWhereInput = {
      ...visibleBudgets(user),
      teamId,
      ...(day && { startsOn: { lte: day }, endsOn: { gte: day } }),
    };
    return this.db.run(user.tenantId, async (tx) => {
      const total = await tx.budget.count({ where });
      const rows = await tx.budget.findMany({
        where,
        include,
        orderBy: [{ startsOn: 'desc' }, { team: { name: 'asc' } }],
        ...pageArgs(query),
      });
      return toPage(await this.withTotals(tx, user.tenantId, rows), total, query);
    });
  }

  get(user: Principal, id: string): Promise<BudgetDto> {
    return this.db.run(user.tenantId, async (tx) => {
      const row = await tx.budget.findFirst({ where: { ...visibleBudgets(user), id }, include });
      const [budget] = row ? await this.withTotals(tx, user.tenantId, [row]) : [];
      if (!budget) throw notFound();
      return budget;
    });
  }

  canSee(tx: TenantTx, user: Principal, id: string): Promise<boolean> {
    return tx.budget.count({ where: { ...visibleBudgets(user), id } }).then((count) => count > 0);
  }

  /** Where a request would be charged, and whether it fits there today. */
  async getImpact(
    tx: TenantTx,
    tenantId: string,
    request: { teamId: string; spendDate: Date; amountMinor: number; purchaseId: string | null },
  ): Promise<BudgetImpactDto> {
    const { teamId, spendDate, amountMinor, purchaseId } = request;
    let committedMinor = 0;
    let where: Prisma.BudgetWhereInput = {
      tenantId,
      teamId,
      startsOn: { lte: spendDate },
      endsOn: { gte: spendDate },
    };
    if (purchaseId) {
      // A linked expense goes to the budget of its purchase, whatever its date.
      const entries = await tx.budgetEntry.findMany({
        where: { tenantId, purchaseId, type: { in: ['COMMIT', 'RELEASE'] } },
      });
      committedMinor = entries.reduce(
        (total, { type, amountMinor }) =>
          type === 'COMMIT' ? total + toMinor(amountMinor) : total - toMinor(amountMinor),
        0,
      );
      where = { tenantId, id: { in: entries.map(({ budgetId }) => budgetId) } };
    }
    const row = await tx.budget.findFirst({ where, include });
    const [budget] = row ? await this.withTotals(tx, tenantId, [row]) : [];
    const neededMinor = Math.max(0, amountMinor - committedMinor);
    if (!budget) return { id: null, availableMinor: 0, neededMinor, status: 'MISSING' };
    const { id, availableMinor } = budget;
    // An overrun budget does not stop what was already committed.
    const fits = neededMinor === 0 || neededMinor <= availableMinor;
    return { id, availableMinor, neededMinor, status: fits ? 'SUFFICIENT' : 'INSUFFICIENT' };
  }

  /** One query for the whole page. */
  private async withTotals(
    tx: TenantTx,
    tenantId: string,
    rows: BudgetRow[],
  ): Promise<BudgetDto[]> {
    const sums = await tx.budgetEntry.groupBy({
      by: ['budgetId', 'type'],
      where: { tenantId, budgetId: { in: rows.map(({ id }) => id) } },
      _sum: { amountMinor: true },
    });
    return rows.map((row) => {
      const amountMinor = toMinor(row.amountMinor);
      const own = sums
        .filter(({ budgetId }) => budgetId === row.id)
        .map(({ type, _sum }) => ({ type, amountMinor: Number(_sum.amountMinor) }));
      return {
        ...toRef(row),
        team: toRef(row.team),
        startsOn: toDay(row.startsOn),
        endsOn: toDay(row.endsOn),
        amountMinor,
        ...budgetTotals(amountMinor, own),
      };
    });
  }
}
