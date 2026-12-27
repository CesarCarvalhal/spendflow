import { Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Request } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/principal.js';
import { BudgetLedgerService } from '../budgets/budget-ledger.service.js';
import { assertVersion, lockVisibleRequest, saveRequest } from './request-access.js';

/** Expenses linked to a purchase, by what they mean for it. */
export interface LinkedExpenses {
  approved: number;
  pending: number;
}

/** What happens to a purchase after its approval. Rules in docs/WORKFLOWS.md. */
@Injectable()
export class PurchasesService {
  constructor(
    private readonly db: TenantDb,
    private readonly ledger: BudgetLedgerService,
    private readonly audit: AuditService,
  ) {}

  close(user: Principal, id: string, version: number): Promise<void> {
    const { tenantId } = user;
    return this.db.run(tenantId, async (tx) => {
      const purchase = await lockVisibleRequest(tx, user, id);
      assertVersion(purchase, version);
      const { approved, pending } = await this.countExpenses(tx, tenantId, id);
      if (purchase.type !== 'PURCHASE' || purchase.status !== 'APPROVED') {
        throw new AppError('INVALID_TRANSITION', 'Only an approved purchase can be closed.');
      }
      if (pending > 0) {
        throw new AppError('PURCHASE_HAS_PENDING_EXPENSES', 'Some expenses wait for approval.');
      }
      if (approved === 0) {
        throw new AppError('INVALID_TRANSITION', 'Without expenses, it is cancelled instead.');
      }
      const releasedMinor = await this.ledger.releaseRest(tx, user, id);
      await saveRequest(tx, purchase, { status: 'CLOSED' });
      await this.audit.record(tx, user, {
        action: 'request.closed',
        entityType: 'request',
        entityId: id,
        fromStatus: 'APPROVED',
        toStatus: 'CLOSED',
        data: { releasedMinor },
      });
    });
  }

  /** For an approved purchase that did not happen. */
  async assertCancellable(tx: TenantTx, user: Principal, purchase: Request): Promise<void> {
    const { tenantId, id, requesterId } = purchase;
    if (requesterId !== user.userId && !user.permissions.has('finance.review')) {
      throw new AppError('FORBIDDEN', 'Only the requester or finance can cancel it.');
    }
    const { approved, pending } = await this.countExpenses(tx, tenantId, id);
    if (approved + pending > 0) {
      throw new AppError('PURCHASE_HAS_EXPENSES', 'It has expenses, so it did happen.');
    }
  }

  /** Until the transaction ends, nobody can close or cancel the purchase. */
  async lockOpen(tx: TenantTx, tenantId: string, id: string): Promise<void> {
    const [purchase] = await tx.$queryRaw<{ status: string }[]>`
      SELECT status::text FROM requests
      WHERE tenant_id = ${tenantId}::uuid AND id = ${id}::uuid FOR UPDATE`;
    if (purchase?.status !== 'APPROVED') {
      throw new AppError('PURCHASE_NOT_AVAILABLE', 'The linked purchase does not admit expenses.');
    }
  }

  async countExpenses(tx: TenantTx, tenantId: string, id: string): Promise<LinkedExpenses> {
    const groups = await tx.request.groupBy({
      by: ['status'],
      where: { tenantId, purchaseId: id },
      _count: true,
    });
    const countOf = (status: Request['status']) =>
      groups.find((group) => group.status === status)?._count ?? 0;
    return { approved: countOf('APPROVED'), pending: countOf('PENDING_APPROVAL') };
  }
}
