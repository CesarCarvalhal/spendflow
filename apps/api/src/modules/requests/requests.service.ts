import { Injectable } from '@nestjs/common';
import { toDay } from '../../common/dates.js';
import { toRef } from '../../common/dto.js';
import { notFound } from '../../common/errors.js';
import { toMinor } from '../../common/money.js';
import { type Page, type PageQuery, pageArgs, toPage } from '../../common/pagination.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Prisma, Request } from '../../generated/prisma/client.js';
import type { Principal } from '../auth/principal.js';
import type { BudgetImpactDto } from '../budgets/budgets.dto.js';
import { BudgetLedgerService } from '../budgets/budget-ledger.service.js';
import { BudgetsService } from '../budgets/budgets.service.js';
import type { FormFieldDto } from '../settings/form-field.dto.js';
import { isManagerOf, whyCannotDecide } from './deciders.js';
import { PurchasesService } from './purchases.service.js';
import { allowedActions, visibleRequests } from './request-access.js';
import type {
  ApprovalsQuery,
  RequestDetailDto,
  RequestEventDto,
  RequestsQuery,
  RequestSummaryDto,
} from './requests.dto.js';

const person = { select: { userId: true, name: true } } as const;
const ref = { select: { id: true, name: true } } as const;

const summaryInclude = {
  requester: person,
  team: ref,
  category: ref,
  steps: { where: { status: 'ACTIVE' }, include: { assignee: person } },
} satisfies Prisma.RequestInclude;

const toPerson = ({ userId, name }: { userId: string; name: string }) => ({ id: userId, name });

function toSummaryDto(
  row: Prisma.RequestGetPayload<{ include: typeof summaryInclude }>,
): RequestSummaryDto {
  const active = row.steps.find(({ status }) => status === 'ACTIVE');
  return {
    id: row.id,
    number: row.number,
    type: row.type,
    status: row.status,
    title: row.title,
    supplier: row.supplier,
    amountMinor: toMinor(row.amountMinor),
    spendDate: toDay(row.spendDate),
    requester: toPerson(row.requester),
    team: toRef(row.team),
    category: toRef(row.category),
    currentStep: active
      ? {
          id: active.id,
          type: active.type,
          assignee: active.assignee && toPerson(active.assignee),
        }
      : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function matches(search: string): Prisma.RequestWhereInput {
  const contains = { contains: search, mode: 'insensitive' as const };
  const [, digits] = /^(?:SF-)?(\d{1,9})$/i.exec(search) ?? [];
  return {
    OR: [
      { title: contains },
      { supplier: contains },
      { requester: { name: contains } },
      ...(digits ? [{ number: Number(digits) }] : []),
    ],
  };
}

function toOrderBy(sort: RequestsQuery['sort']): Prisma.RequestOrderByWithRelationInput[] {
  const direction = sort.startsWith('-') ? 'desc' : 'asc';
  return sort.endsWith('createdAt')
    ? [{ createdAt: direction }, { id: direction }]
    : [{ amountMinor: { sort: direction, nulls: 'last' } }, { id: direction }];
}

/** Reading. Changes live in RequestWorkflowService. */
@Injectable()
export class RequestsService {
  constructor(
    private readonly db: TenantDb,
    private readonly budgets: BudgetsService,
    private readonly ledger: BudgetLedgerService,
    private readonly purchases: PurchasesService,
  ) {}

  list(user: Principal, query: RequestsQuery): Promise<Page<RequestSummaryDto>> {
    const { type, status, teamId, categoryId, requesterId, purchaseId, mine } = query;
    const { from, to, search } = query;
    const where: Prisma.RequestWhereInput = {
      type,
      status,
      teamId,
      categoryId,
      requesterId,
      purchaseId,
      spendDate: { gte: from && new Date(from), lte: to && new Date(to) },
      AND: [
        visibleRequests(user),
        mine ? { requesterId: user.userId } : {},
        search ? matches(search) : {},
      ],
    };
    return this.db.run(user.tenantId, async (tx) => {
      const total = await tx.request.count({ where });
      const rows = await tx.request.findMany({
        where,
        include: summaryInclude,
        orderBy: toOrderBy(query.sort),
        ...pageArgs(query),
      });
      return toPage(rows.map(toSummaryDto), total, query);
    });
  }

  /** What the person can decide now: the same answer as `whyCannotDecide`, for a whole page. */
  listDecidable(user: Principal, query: ApprovalsQuery): Promise<Page<RequestSummaryDto>> {
    const { tenantId, userId, role, permissions } = user;
    const ownSteps: Prisma.ApprovalStepWhereInput[] = [
      ...(permissions.has('finance.review') ? [{ type: 'FINANCE' as const }] : []),
      ...(permissions.has('requests.decide')
        ? [
            { assigneeId: userId },
            {
              type: 'TEAM_MANAGER' as const,
              request: { team: { members: { some: { userId, isManager: true } } } },
            },
          ]
        : []),
    ];
    const seesAll = role === 'ADMIN' && query.scope === 'all';
    return this.db.run(tenantId, async (tx) => {
      // Prisma cannot compare the round of a step with the one of its request.
      const decided = await tx.$queryRaw<{ id: string }[]>`
        SELECT r.id FROM requests r
        JOIN approval_steps s
          ON s.tenant_id = r.tenant_id AND s.request_id = r.id AND s.round = r.round
        WHERE r.tenant_id = ${tenantId}::uuid AND r.status = 'PENDING_APPROVAL'
          AND s.decided_by_id = ${userId}::uuid
          -- The same exception as whoDecided().
          AND NOT (s.type = 'FINANCE' AND EXISTS (
            SELECT 1 FROM approval_steps a
            WHERE a.tenant_id = r.tenant_id AND a.request_id = r.id
              AND a.status = 'ACTIVE' AND a.origin = 'BUDGET'))`;
      const where: Prisma.RequestWhereInput = {
        tenantId,
        status: 'PENDING_APPROVAL',
        requesterId: { not: userId },
        id: { notIn: decided.map(({ id }) => id) },
        steps: { some: { status: 'ACTIVE', ...(!seesAll && { OR: ownSteps }) } },
      };
      const total = await tx.request.count({ where });
      const rows = await tx.request.findMany({
        where,
        include: summaryInclude,
        orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
        ...pageArgs(query),
      });
      return toPage(rows.map(toSummaryDto), total, query);
    });
  }

  get(user: Principal, id: string): Promise<RequestDetailDto> {
    const { tenantId } = user;
    return this.db.run(tenantId, async (tx) => {
      const row = await tx.request.findFirst({
        where: { AND: [{ id }, visibleRequests(user)] },
        include: {
          ...summaryInclude,
          steps: {
            include: { assignee: person, decidedBy: person },
            orderBy: [{ round: 'asc' }, { position: 'asc' }],
          },
          attachments: { orderBy: { createdAt: 'asc' } },
          formVersion: true,
        },
      });
      if (!row) throw notFound();
      const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } });
      const purchase =
        row.purchaseId &&
        (await tx.request.findFirst({
          where: { AND: [{ id: row.purchaseId }, visibleRequests(user)] },
          select: { id: true, number: true, title: true },
        }));
      const isOpenPurchase = row.type === 'PURCHASE' && row.status === 'APPROVED';
      const canDecide =
        row.status === 'PENDING_APPROVAL' &&
        !whyCannotDecide(
          user,
          row,
          row.steps.filter(({ round }) => round === row.round),
          await isManagerOf(tx, user, row.teamId),
        );
      return {
        ...toSummaryDto(row),
        description: row.description,
        version: row.version,
        round: row.round,
        currency: tenant.currency,
        formVersion: {
          id: row.formVersion.id,
          formId: row.formVersion.formId,
          version: row.formVersion.version,
          fields: row.formVersion.fields as unknown as FormFieldDto[],
        },
        customValues: row.customValues as Record<string, unknown>,
        steps: row.steps.map((step) => ({
          id: step.id,
          round: step.round,
          position: step.position,
          type: step.type,
          origin: step.origin,
          status: step.status,
          assignee: step.assignee && toPerson(step.assignee),
          decidedBy: step.decidedBy && toPerson(step.decidedBy),
          decidedAt: step.decidedAt?.toISOString() ?? null,
          authorizedOverrunMinor: toMinor(step.authorizedOverrunMinor),
        })),
        attachments: row.attachments.map((file) => ({
          id: file.id,
          fieldKey: file.fieldKey,
          fileName: file.fileName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
        })),
        purchase: purchase || null,
        budget: await this.getBudget(tx, user, row),
        committedMinor: isOpenPurchase
          ? ((await this.ledger.getCommitment(tx, tenantId, id))?.leftMinor ?? 0)
          : null,
        allowedActions: allowedActions(
          user,
          row,
          canDecide,
          isOpenPurchase ? await this.purchases.countExpenses(tx, tenantId, id) : null,
        ),
      };
    });
  }

  history(user: Principal, id: string, query: PageQuery): Promise<Page<RequestEventDto>> {
    const { tenantId } = user;
    return this.db.run(tenantId, async (tx) => {
      const visible = await tx.request.count({ where: { AND: [{ id }, visibleRequests(user)] } });
      if (!visible) throw notFound();
      const where = { tenantId, entityType: 'request', entityId: id };
      const total = await tx.auditEvent.count({ where });
      const events = await tx.auditEvent.findMany({
        where,
        include: { actor: person, comment: { select: { body: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...pageArgs(query),
      });
      return toPage(
        events.map((event) => ({
          id: event.id,
          action: event.action,
          actor: event.actor && toPerson(event.actor),
          fromStatus: event.fromStatus,
          toStatus: event.toStatus,
          comment: event.comment?.body ?? null,
          createdAt: event.createdAt.toISOString(),
        })),
        total,
        query,
      );
    });
  }

  /** Once resolved, the effect is already in the entries of the budget. */
  private async getBudget(
    tx: TenantTx,
    user: Principal,
    request: Request,
  ): Promise<BudgetImpactDto | null> {
    const { status, spendDate, amountMinor, teamId, purchaseId } = request;
    const isOpen = ['DRAFT', 'PENDING_APPROVAL', 'RETURNED'].includes(status);
    if (!isOpen || !spendDate || amountMinor === null) return null;
    const impact = await this.ledger.getImpact(tx, user.tenantId, {
      teamId,
      spendDate,
      amountMinor: toMinor(amountMinor),
      purchaseId,
    });
    const { budget, availableMinor, neededMinor, missingMinor } = impact;
    if (!budget) return { id: null, availableMinor, neededMinor, missingMinor, status: 'MISSING' };
    if (!(await this.budgets.canSee(tx, user, budget.id))) return null;
    const budgetStatus = missingMinor > 0 ? 'INSUFFICIENT' : 'SUFFICIENT';
    return { id: budget.id, availableMinor, neededMinor, missingMinor, status: budgetStatus };
  }
}
