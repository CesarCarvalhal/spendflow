import { Injectable } from '@nestjs/common';
import { AppError, notFound } from '../../common/errors.js';
import { toMinor } from '../../common/money.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { ApprovalStep, Request } from '../../generated/prisma/client.js';
import type { NotificationType, RequestStatus } from '../../generated/prisma/enums.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/principal.js';
import { BudgetLedgerService, type Charge, type Impact } from '../budgets/budget-ledger.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { findDeciders, isManagerOf, isOwnStep, whoDecided, whyCannotDecide } from './deciders.js';
import { PurchasesService } from './purchases.service.js';
import {
  addComment,
  assertVersion,
  lockVisibleRequest,
  saveRequest,
  visibleRequests,
} from './request-access.js';
import type { Decision, DecisionDto, RequestCommentDto } from './requests.dto.js';

const OUTCOMES = {
  APPROVE: { status: 'APPROVED', action: 'request.approved', notice: 'REQUEST_APPROVED' },
  REJECT: { status: 'REJECTED', action: 'request.rejected', notice: 'REQUEST_REJECTED' },
  RETURN: { status: 'RETURNED', action: 'request.returned', notice: 'REQUEST_RETURNED' },
} as const satisfies Record<
  Decision,
  { status: RequestStatus; action: string; notice: NotificationType }
>;

/** What others do with a request that was sent. Rules in docs/WORKFLOWS.md. */
@Injectable()
export class ApprovalsService {
  constructor(
    private readonly db: TenantDb,
    private readonly ledger: BudgetLedgerService,
    private readonly purchases: PurchasesService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  decide(user: Principal, id: string, input: DecisionDto): Promise<void> {
    const { tenantId, userId } = user;
    const { stepId, version, decision, comment } = input;
    const isApproval = decision === 'APPROVE';
    if ((!isApproval || input.authorizedOverrunMinor) && !comment) {
      throw new AppError('VALIDATION_ERROR', 'Explain the decision.', [
        { path: 'comment', code: 'required' },
      ]);
    }
    return this.db.run(tenantId, async (tx) => {
      const request = await lockVisibleRequest(tx, user, id);
      // First of all: whoever arrives second must hear that somebody else decided.
      assertVersion(request, version);
      const { round, teamId, requesterId, title } = request;
      const steps = await tx.approvalStep.findMany({
        where: { tenantId, requestId: id, round },
        orderBy: { position: 'asc' },
      });
      const isManager = await isManagerOf(tx, user, teamId);
      const problem = whyCannotDecide(user, request, steps, isManager);
      if (problem) throw new AppError(problem, 'This person cannot decide the request now.');
      const active = steps.find(({ status }) => status === 'ACTIVE');
      if (active?.id !== stepId) {
        throw new AppError('VERSION_CONFLICT', 'The request is in another step.');
      }
      if (input.authorizedOverrunMinor && (!isApproval || active.type !== 'FINANCE')) {
        throw new AppError('VALIDATION_ERROR', 'Only finance authorizes an overrun.', [
          { path: 'authorizedOverrunMinor', code: 'notAllowed' },
        ]);
      }

      const outcome = OUTCOMES[decision];
      const waiting = isApproval ? steps.find(({ status }) => status === 'WAITING') : undefined;
      const isLast = isApproval && !waiting;
      // Finance decides about money, and the last approval spends it.
      const check =
        isLast || (isApproval && active.type === 'FINANCE')
          ? await this.checkBudget(tx, request, steps, active, input.authorizedOverrunMinor ?? 0)
          : null;
      const commentId = comment ? await addComment(tx, user, id, comment, stepId) : undefined;
      const decided = {
        ...active,
        status: outcome.status,
        decidedById: userId,
        authorizedOverrunMinor: check?.authorizedMinor ?? null,
      };
      await tx.approvalStep.update({
        where: { tenantId_id: { tenantId, id: stepId } },
        data: {
          status: decided.status,
          decidedById: userId,
          decidedAt: new Date(),
          authorizedOverrunMinor: decided.authorizedOverrunMinor,
        },
      });

      let next = waiting;
      if (waiting) {
        await tx.approvalStep.update({
          where: { tenantId_id: { tenantId, id: waiting.id } },
          data: { status: 'ACTIVE' },
        });
      } else if (check?.needsFinance) {
        next = await tx.approvalStep.create({
          data: {
            tenantId,
            requestId: id,
            round,
            position: active.position + 1,
            type: 'FINANCE',
            origin: 'BUDGET',
            status: 'ACTIVE',
          },
        });
      } else {
        await tx.approvalStep.updateMany({
          where: { tenantId, requestId: id, round, status: 'WAITING' },
          data: { status: 'SKIPPED' },
        });
      }
      const status = next ? 'PENDING_APPROVAL' : outcome.status;
      const isFinal = status === 'APPROVED' || status === 'REJECTED';
      await saveRequest(tx, request, { status, ...(isFinal && { resolvedAt: new Date() }) });
      if (status === 'APPROVED' && check) {
        const amountMinor = toCharge(request).amountMinor;
        await this.ledger.charge(tx, user, { ...request, amountMinor }, check.impact);
      }

      await this.audit.record(tx, user, {
        action: outcome.action,
        entityType: 'request',
        entityId: id,
        fromStatus: request.status,
        toStatus: status,
        commentId,
        data: {
          round,
          position: active.position,
          ...(!isOwnStep(user, active, isManager) && { asAdmin: true }),
          ...(check?.authorizedMinor && { authorizedOverrunMinor: check.authorizedMinor }),
          ...(check?.needsFinance && { sentToFinance: true }),
        },
      });

      const others = steps.map((step) => (step.id === stepId ? decided : step));
      await this.notifications.notify(
        tx,
        user,
        next ? await findDeciders(tx, request, next, whoDecided(others, next)) : [requesterId],
        {
          type: next ? 'APPROVAL_REQUESTED' : outcome.notice,
          requestId: id,
          data: { title },
        },
      );
    });
  }

  /**
   * Locks the budget until the end of the transaction and looks for the money. A person who is not
   * from finance never gets stuck here: their approval stays and finance has the last word.
   */
  private async checkBudget(
    tx: TenantTx,
    request: Request,
    steps: ApprovalStep[],
    active: ApprovalStep,
    acceptedMinor: number,
  ): Promise<{ impact: Impact; needsFinance: boolean; authorizedMinor: number | null }> {
    const { tenantId, purchaseId } = request;
    // Always in this order: request, purchase, budget.
    if (purchaseId) await this.purchases.lockOpen(tx, tenantId, purchaseId);
    const impact = await this.ledger.getImpact(tx, tenantId, toCharge(request), { lock: true });
    const { budget, missingMinor } = impact;
    const authorized = Math.max(
      0,
      ...steps.map(({ authorizedOverrunMinor }) => toMinor(authorizedOverrunMinor) ?? 0),
    );
    if (budget && missingMinor <= authorized) {
      return { impact, needsFinance: false, authorizedMinor: null };
    }
    if (active.type !== 'FINANCE') return { impact, needsFinance: true, authorizedMinor: null };
    if (!budget) throw new AppError('BUDGET_NOT_FOUND', 'The team has no budget for that day.');
    if (missingMinor > acceptedMinor) {
      throw new AppError('BUDGET_EXCEEDED', 'The request exceeds the available budget.');
    }
    return { impact, needsFinance: false, authorizedMinor: missingMinor };
  }

  comment(user: Principal, id: string, body: string): Promise<RequestCommentDto> {
    const { tenantId } = user;
    return this.db.run(tenantId, async (tx) => {
      const request = await tx.request.findFirst({
        where: { AND: [{ id }, visibleRequests(user)] },
        include: {
          steps: { where: { decidedById: { not: null } }, select: { decidedById: true } },
          comments: { distinct: ['authorId'], select: { authorId: true } },
        },
      });
      if (!request) throw notFound();
      if (request.status === 'DRAFT') {
        throw new AppError('INVALID_TRANSITION', 'A draft has nobody to talk to.');
      }
      const commentId = await addComment(tx, user, id, body);
      await this.audit.record(tx, user, {
        action: 'request.commented',
        entityType: 'request',
        entityId: id,
        commentId,
      });
      const involved = [
        request.requesterId,
        ...request.steps.flatMap(({ decidedById }) => decidedById ?? []),
        ...request.comments.map(({ authorId }) => authorId),
      ];
      await this.notifications.notify(tx, user, involved, {
        type: 'REQUEST_COMMENTED',
        requestId: id,
        data: { title: request.title },
      });
      return { id: commentId, body };
    });
  }
}

/** The database does not let a request be sent without them. */
function toCharge({ teamId, spendDate, amountMinor, purchaseId }: Request): Charge {
  if (!spendDate || amountMinor === null) throw new Error('A sent request is always complete');
  return { teamId, spendDate, amountMinor: toMinor(amountMinor), purchaseId };
}
