import { Injectable } from '@nestjs/common';
import { AppError, notFound } from '../../common/errors.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { NotificationType, RequestStatus } from '../../generated/prisma/enums.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/principal.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { findDeciders, isManagerOf, isOwnStep, whyCannotDecide } from './deciders.js';
import {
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
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  decide(user: Principal, id: string, input: DecisionDto): Promise<void> {
    const { tenantId, userId } = user;
    const { stepId, version, decision, comment } = input;
    if (decision !== 'APPROVE' && !comment) {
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

      const outcome = OUTCOMES[decision];
      const next =
        decision === 'APPROVE' ? steps.find(({ status }) => status === 'WAITING') : undefined;
      const status = next ? 'PENDING_APPROVAL' : outcome.status;
      const commentId = comment ? await this.addComment(tx, user, id, comment, stepId) : undefined;

      await tx.approvalStep.update({
        where: { tenantId_id: { tenantId, id: stepId } },
        data: { status: outcome.status, decidedById: userId, decidedAt: new Date() },
      });
      if (next) {
        await tx.approvalStep.update({
          where: { tenantId_id: { tenantId, id: next.id } },
          data: { status: 'ACTIVE' },
        });
      } else {
        await tx.approvalStep.updateMany({
          where: { tenantId, requestId: id, round, status: 'WAITING' },
          data: { status: 'SKIPPED' },
        });
      }
      const isFinal = status === 'APPROVED' || status === 'REJECTED';
      await saveRequest(tx, request, { status, ...(isFinal && { resolvedAt: new Date() }) });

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
        },
      });

      const decided = steps.flatMap(({ decidedById }) => decidedById ?? []);
      await this.notifications.notify(
        tx,
        user,
        next ? await findDeciders(tx, request, next, [...decided, userId]) : [requesterId],
        {
          type: next ? 'APPROVAL_REQUESTED' : outcome.notice,
          requestId: id,
          data: { title },
        },
      );
    });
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
      const commentId = await this.addComment(tx, user, id, body);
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

  private async addComment(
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
}
