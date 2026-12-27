import { AppError, notFound } from '../../common/errors.js';
import type { TenantTx } from '../../database/tenant-db.js';
import type { Prisma, Request } from '../../generated/prisma/client.js';
import type { RequestStatus } from '../../generated/prisma/enums.js';
import type { Principal } from '../auth/principal.js';
import type { LinkedExpenses } from './purchases.service.js';

/**
 * Which requests a person can see. The only place that decides it: lists, details,
 * attachments and history must all use this filter. Rules in docs/PERMISSIONS.md.
 */
export function visibleRequests(principal: Principal): Prisma.RequestWhereInput {
  const { tenantId, userId, role, permissions } = principal;
  if (role === 'ADMIN') return { tenantId };

  const conditions: Prisma.RequestWhereInput[] = [
    { requesterId: userId },
    { steps: { some: { assigneeId: userId } } },
  ];
  if (permissions.has('finance.review')) {
    conditions.push({ status: { not: 'DRAFT' } });
  } else if (permissions.has('requests.decide')) {
    conditions.push({
      status: { not: 'DRAFT' },
      team: { members: { some: { userId, isManager: true } } },
    });
  }
  return { tenantId, OR: conditions };
}

const REQUESTER_ACTIONS = ['edit', 'submit', 'cancel'] as const;
type RequesterAction = (typeof REQUESTER_ACTIONS)[number];

const DECISION_ACTIONS = ['approve', 'reject', 'return'] as const;
export const REQUEST_ACTIONS = [
  ...REQUESTER_ACTIONS,
  ...DECISION_ACTIONS,
  'close',
  'comment',
] as const;
export type RequestAction = (typeof REQUEST_ACTIONS)[number];

const ALLOWED_STATUSES: Record<RequesterAction, readonly RequestStatus[]> = {
  edit: ['DRAFT', 'RETURNED'],
  submit: ['DRAFT', 'RETURNED'],
  cancel: ['DRAFT', 'RETURNED', 'PENDING_APPROVAL'],
};

interface Target {
  requesterId: string;
  status: RequestStatus;
}

/** For somebody who can see the request. */
export const allowedActions = (
  user: Principal,
  request: Target,
  canDecide: boolean,
  /** Only for an approved purchase. */
  expenses: LinkedExpenses | null,
): RequestAction[] => [
  ...REQUESTER_ACTIONS.filter(
    (action) =>
      request.requesterId === user.userId && ALLOWED_STATUSES[action].includes(request.status),
  ),
  ...(canDecide ? DECISION_ACTIONS : []),
  ...(expenses ? purchaseActions(user, request, expenses) : []),
  ...(request.status === 'DRAFT' ? [] : (['comment'] as const)),
];

/** With expenses it did happen, so it is closed; without them, cancelled. */
function purchaseActions(
  user: Principal,
  { requesterId }: Target,
  { approved, pending }: LinkedExpenses,
): RequestAction[] {
  const isFinance = user.permissions.has('finance.review');
  if (pending > 0) return [];
  if (approved > 0) return isFinance ? ['close'] : [];
  return isFinance || requesterId === user.userId ? ['cancel'] : [];
}

/** The person can already see the request, so the error may say why. */
export function assertCan(user: Principal, action: RequesterAction, request: Target): void {
  if (request.requesterId !== user.userId) {
    throw new AppError('FORBIDDEN', 'Only the requester can do this.');
  }
  if (!ALLOWED_STATUSES[action].includes(request.status)) {
    throw new AppError('INVALID_TRANSITION', `Not possible with status ${request.status}.`);
  }
}

/** Locks a request the person can see, so two actions on it go one after the other. */
export async function lockVisibleRequest(tx: TenantTx, user: Principal, id: string) {
  const { tenantId } = user;
  await tx.$queryRaw`
    SELECT 1 FROM requests
    WHERE tenant_id = ${tenantId}::uuid AND id = ${id}::uuid FOR UPDATE`;
  const request = await tx.request.findFirst({ where: { AND: [{ id }, visibleRequests(user)] } });
  if (!request) throw notFound();
  return request;
}

/** Somebody else may have changed it since the person looked. */
export function assertVersion(request: Request, version: number): void {
  if (request.version !== version) {
    throw new AppError('VERSION_CONFLICT', 'The request changed in the meantime.');
  }
}

export async function addComment(
  tx: TenantTx,
  { tenantId, userId }: Principal,
  requestId: string,
  body: string,
  stepId?: string,
): Promise<string> {
  const { id } = await tx.requestComment.create({
    data: { tenantId, requestId, authorId: userId, stepId, body },
  });
  return id;
}

/** Only for a locked request. Every change moves the version. */
export async function saveRequest(
  tx: TenantTx,
  { tenantId, id }: Request,
  data: Prisma.RequestUncheckedUpdateInput,
): Promise<void> {
  await tx.request.update({
    where: { tenantId_id: { tenantId, id } },
    data: { ...data, version: { increment: 1 } },
  });
}
