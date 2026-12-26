import { AppError, notFound } from '../../common/errors.js';
import type { TenantTx } from '../../database/tenant-db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { RequestStatus } from '../../generated/prisma/enums.js';
import type { Principal } from '../auth/principal.js';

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

export const REQUEST_ACTIONS = ['edit', 'submit', 'cancel'] as const;
export type RequestAction = (typeof REQUEST_ACTIONS)[number];

const ALLOWED_STATUSES: Record<RequestAction, readonly RequestStatus[]> = {
  edit: ['DRAFT', 'RETURNED'],
  submit: ['DRAFT', 'RETURNED'],
  cancel: ['DRAFT', 'RETURNED', 'PENDING_APPROVAL'],
};

interface Target {
  requesterId: string;
  status: RequestStatus;
}

/** All of these belong to the requester. Deciding arrives in phase 4. */
export const allowedActions = (user: Principal, request: Target): RequestAction[] =>
  REQUEST_ACTIONS.filter(
    (action) =>
      request.requesterId === user.userId && ALLOWED_STATUSES[action].includes(request.status),
  );

/** The person can already see the request, so the error may say why. */
export function assertCan(user: Principal, action: RequestAction, request: Target): void {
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
