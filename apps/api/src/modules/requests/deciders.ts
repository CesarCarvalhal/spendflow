import type { ErrorCode } from '../../common/errors.js';
import type { TenantTx } from '../../database/tenant-db.js';
import type { ApprovalStep, Prisma, Request } from '../../generated/prisma/client.js';
import type { Principal } from '../auth/principal.js';

type Step = Pick<ApprovalStep, 'type' | 'assigneeId'>;
type RoundStep = Step & Pick<ApprovalStep, 'origin' | 'status' | 'decidedById'>;

/**
 * People who cannot decide `next` because they already decided in the round. Whoever reviewed it
 * for finance can review it again when the money runs out halfway.
 */
export const whoDecided = (
  steps: readonly RoundStep[],
  next: Pick<ApprovalStep, 'origin'>,
): string[] =>
  steps.flatMap(({ type, decidedById }) =>
    decidedById && !(next.origin === 'BUDGET' && type === 'FINANCE') ? [decidedById] : [],
  );

/** The step is theirs. An admin can also decide the rest, as a substitute. */
export function isOwnStep(user: Principal, step: Step, isManager: boolean): boolean {
  const { userId, permissions } = user;
  if (step.type === 'FINANCE') return permissions.has('finance.review');
  if (!permissions.has('requests.decide')) return false;
  return step.type === 'TEAM_MANAGER' ? isManager : step.assigneeId === userId;
}

/** Why the person cannot decide the active step, or null when they can. */
export function whyCannotDecide(
  user: Principal,
  request: Pick<Request, 'requesterId'>,
  /** Of the current round. */
  steps: readonly RoundStep[],
  isManager: boolean,
): Extract<
  ErrorCode,
  'FORBIDDEN' | 'SELF_APPROVAL_FORBIDDEN' | 'DUPLICATE_APPROVER' | 'INVALID_TRANSITION'
> | null {
  const active = steps.find(({ status }) => status === 'ACTIVE');
  if (!active) return 'INVALID_TRANSITION';
  if (user.role !== 'ADMIN' && !isOwnStep(user, active, isManager)) return 'FORBIDDEN';
  // These two bind admins as well.
  if (request.requesterId === user.userId) return 'SELF_APPROVAL_FORBIDDEN';
  if (whoDecided(steps, active).includes(user.userId)) return 'DUPLICATE_APPROVER';
  return null;
}

export const isManagerOf = (tx: TenantTx, { tenantId, userId }: Principal, teamId: string) =>
  tx.teamMember
    .count({ where: { tenantId, teamId, userId, isManager: true } })
    .then((count) => count > 0);

/** Who to tell that a step is waiting. Admins, who can always step in, only if nobody else can. */
export async function findDeciders(
  tx: TenantTx,
  { tenantId, teamId, requesterId }: Request,
  step: Step,
  /** People who already decided in this round. */
  decided: string[] = [],
): Promise<string[]> {
  const find = async (condition: Prisma.MembershipWhereInput) => {
    const people = await tx.membership.findMany({
      where: {
        AND: [
          { tenantId, status: 'ACTIVE', userId: { notIn: [requesterId, ...decided] } },
          condition,
        ],
      },
      select: { userId: true },
    });
    return people.map(({ userId }) => userId);
  };
  const conditions = {
    TEAM_MANAGER: { teams: { some: { teamId, isManager: true } } },
    FINANCE: { permissions: { some: { permission: 'finance.review' } } },
    // An assignee who became an employee can no longer decide.
    SPECIFIC_USER: { userId: step.assigneeId ?? undefined, role: { not: 'EMPLOYEE' } },
  } satisfies Record<Step['type'], Prisma.MembershipWhereInput>;
  const people = await find(conditions[step.type]);
  return people.length > 0 ? people : find({ role: 'ADMIN' });
}
