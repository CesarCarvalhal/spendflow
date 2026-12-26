import { Injectable } from '@nestjs/common';
import { toDay } from '../../common/dates.js';
import { toMinor } from '../../common/money.js';
import type { TenantTx } from '../../database/tenant-db.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { BudgetEntryType, RequestType } from '../../generated/prisma/enums.js';
import type { Principal } from '../auth/principal.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { budgetTotals, type EntrySum, reachedThreshold } from './budget-totals.js';

export interface Charge {
  teamId: string;
  spendDate: Date;
  amountMinor: number;
  purchaseId: string | null;
}

/** What a request would do to its budget. */
export interface Impact {
  budget: { id: string; teamId: string; amountMinor: number; consumedMinor: number } | null;
  /** 0 without a budget. */
  availableMinor: number;
  /** What it takes from the available amount: only the excess in linked expenses. */
  neededMinor: number;
  /** How far below zero the budget would end. */
  missingMinor: number;
  /** What the linked purchase still has committed. */
  committedMinor: number;
}

/**
 * The only place that writes budget entries. Whoever writes locks the budget first and adds up
 * after that, so two approvals never count on the same money.
 */
@Injectable()
export class BudgetLedgerService {
  constructor(private readonly notifications: NotificationsService) {}

  async sumEntries(
    tx: TenantTx,
    tenantId: string,
    budgetIds: string[],
  ): Promise<Map<string, EntrySum[]>> {
    const rows = await tx.budgetEntry.groupBy({
      by: ['budgetId', 'type'],
      where: { tenantId, budgetId: { in: budgetIds } },
      _sum: { amountMinor: true },
    });
    const sums = new Map<string, EntrySum[]>(budgetIds.map((id) => [id, []]));
    for (const { budgetId, type, _sum } of rows) {
      sums.get(budgetId)?.push({ type, amountMinor: Number(_sum.amountMinor) });
    }
    return sums;
  }

  /** With `lock`, nobody else can change the budget until the transaction ends. */
  async getImpact(
    tx: TenantTx,
    tenantId: string,
    { teamId, spendDate, amountMinor, purchaseId }: Charge,
    { lock = false } = {},
  ): Promise<Impact> {
    const commitment = purchaseId ? await this.getCommitment(tx, tenantId, purchaseId) : null;
    const day = toDay(spendDate);
    // A linked expense goes to the budget of its purchase, whatever its date.
    const isTheOne = purchaseId
      ? Prisma.sql`id = ${commitment?.budgetId ?? null}::uuid`
      : Prisma.sql`team_id = ${teamId}::uuid AND ${day}::date BETWEEN starts_on AND ends_on`;
    const [row] = await tx.$queryRaw<{ id: string; team_id: string; amount_minor: bigint }[]>`
      SELECT id, team_id, amount_minor FROM budgets
      WHERE tenant_id = ${tenantId}::uuid AND ${isTheOne}
      ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}`;

    const committedMinor = commitment?.leftMinor ?? 0;
    const neededMinor = Math.max(0, amountMinor - committedMinor);
    if (!row) {
      return { budget: null, availableMinor: 0, neededMinor, missingMinor: 0, committedMinor };
    }
    const sums = await this.sumEntries(tx, tenantId, [row.id]);
    const total = toMinor(row.amount_minor);
    const { availableMinor, consumedMinor } = budgetTotals(total, sums.get(row.id) ?? []);
    return {
      budget: { id: row.id, teamId: row.team_id, amountMinor: total, consumedMinor },
      availableMinor,
      neededMinor,
      // An overrun budget does not stop what was already committed.
      missingMinor: neededMinor === 0 ? 0 : Math.max(0, neededMinor - availableMinor),
      committedMinor,
    };
  }

  /** The effect of the last approval. `impact` must come from a locked budget. */
  async charge(
    tx: TenantTx,
    actor: Principal,
    request: { id: string; type: RequestType; amountMinor: number; purchaseId: string | null },
    { budget, committedMinor }: Impact,
  ): Promise<void> {
    if (!budget) throw new Error('A request cannot be charged without a budget');
    const { id, type, amountMinor, purchaseId } = request;
    const add = (type: BudgetEntryType, amountMinor: number, purchaseId: string | null) =>
      this.addEntry(tx, actor, {
        budgetId: budget.id,
        requestId: id,
        type,
        amountMinor,
        purchaseId,
      });
    if (type === 'PURCHASE') {
      await add('COMMIT', amountMinor, id);
      return;
    }
    // The expense takes the place of what its purchase had committed.
    const releasedMinor = Math.min(amountMinor, committedMinor);
    if (releasedMinor > 0) await add('RELEASE', releasedMinor, purchaseId);
    await add('CONSUME', amountMinor, null);
    await this.warn(tx, actor, budget, budget.consumedMinor + amountMinor);
  }

  /** Gives back what a purchase no longer needs. The purchase must be locked. */
  async releaseRest(tx: TenantTx, actor: Principal, purchaseId: string): Promise<number> {
    const { tenantId } = actor;
    const commitment = await this.getCommitment(tx, tenantId, purchaseId);
    if (!commitment || commitment.leftMinor <= 0) return 0;
    const { budgetId, leftMinor } = commitment;
    await tx.$queryRaw`
      SELECT 1 FROM budgets
      WHERE tenant_id = ${tenantId}::uuid AND id = ${budgetId}::uuid FOR UPDATE`;
    await this.addEntry(tx, actor, {
      budgetId,
      requestId: purchaseId,
      type: 'RELEASE',
      amountMinor: leftMinor,
      purchaseId,
    });
    return leftMinor;
  }

  /** Null when the purchase never committed anything. */
  async getCommitment(
    tx: TenantTx,
    tenantId: string,
    purchaseId: string,
  ): Promise<{ budgetId: string; leftMinor: number } | null> {
    const entries = await tx.budgetEntry.findMany({
      where: { tenantId, purchaseId },
      select: { budgetId: true, type: true, amountMinor: true },
    });
    const [first] = entries;
    if (!first) return null;
    const leftMinor = entries.reduce(
      (total, { type, amountMinor }) => total + toMinor(amountMinor) * (type === 'COMMIT' ? 1 : -1),
      0,
    );
    return { budgetId: first.budgetId, leftMinor };
  }

  private async addEntry(
    tx: TenantTx,
    { tenantId, userId }: Principal,
    entry: {
      budgetId: string;
      requestId: string;
      type: BudgetEntryType;
      amountMinor: number;
      purchaseId: string | null;
    },
  ): Promise<void> {
    await tx.budgetEntry.create({ data: { ...entry, tenantId, actorId: userId } });
  }

  /** One notice, with the highest threshold that this expense crossed. */
  private async warn(
    tx: TenantTx,
    actor: Principal,
    { id, teamId, amountMinor, consumedMinor }: NonNullable<Impact['budget']>,
    nowMinor: number,
  ): Promise<void> {
    const { tenantId } = actor;
    const { budgetAlertThresholds } = await tx.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: { budgetAlertThresholds: true },
    });
    const before = reachedThreshold(budgetAlertThresholds, amountMinor, consumedMinor);
    const threshold = reachedThreshold(budgetAlertThresholds, amountMinor, nowMinor);
    if (threshold === null || threshold === before) return;
    const team = await tx.team.findUniqueOrThrow({
      where: { tenantId_id: { tenantId, id: teamId } },
      select: { name: true },
    });
    const people = await tx.membership.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',
        OR: [
          { teams: { some: { teamId, isManager: true } } },
          { permissions: { some: { permission: 'budgets.manage' } } },
          { role: 'ADMIN' },
        ],
      },
      select: { userId: true },
    });
    await this.notifications.notify(
      tx,
      actor,
      people.map(({ userId }) => userId),
      { type: 'BUDGET_THRESHOLD_REACHED', budgetId: id, data: { title: team.name, threshold } },
    );
  }
}
