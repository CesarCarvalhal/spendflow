import type { Prisma } from '../../generated/prisma/client.js';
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
