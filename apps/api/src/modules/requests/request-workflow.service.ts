import { Injectable } from '@nestjs/common';
import {
  checkCustomValues,
  type CustomValues,
  type FormField,
  initialValues,
} from '@spendflow/shared';
import { AppError, type FieldError } from '../../common/errors.js';
import { toMinor } from '../../common/money.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Prisma, Request } from '../../generated/prisma/client.js';
import type { RequestType, StepOrigin, StepType } from '../../generated/prisma/enums.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/principal.js';
import { BudgetsService } from '../budgets/budgets.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { FormsService } from '../settings/forms.service.js';
import type { FormVersionDto } from '../settings/settings.dto.js';
import { pickRule } from './pick-rule.js';
import {
  assertCan,
  lockVisibleRequest,
  type RequestAction,
  visibleRequests,
} from './request-access.js';
import type { CreateRequestDto, UpdateRequestDto } from './requests.dto.js';

const HOUR_MS = 60 * 60 * 1000;

interface Step {
  type: StepType;
  assigneeId: string | null;
  origin: StepOrigin;
}

const invalid = (errors: FieldError[]) =>
  new AppError('VALIDATION_ERROR', 'Some fields are not valid.', errors);

/** Every change of a request by its requester. Rules in docs/WORKFLOWS.md. */
@Injectable()
export class RequestWorkflowService {
  constructor(
    private readonly db: TenantDb,
    private readonly forms: FormsService,
    private readonly budgets: BudgetsService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  create(user: Principal, input: CreateRequestDto): Promise<string> {
    const { tenantId, userId } = user;
    return this.db.run(tenantId, async (tx) => {
      const content = await this.toContent(tx, user, input);
      const { nextRequestNumber } = await tx.tenant.update({
        where: { id: tenantId },
        data: { nextRequestNumber: { increment: 1 } },
      });
      const { id } = await tx.request.create({
        data: {
          ...content,
          tenantId,
          type: input.type,
          number: nextRequestNumber - 1,
          requesterId: userId,
        },
      });
      await this.audit.record(tx, user, {
        action: 'request.created',
        entityType: 'request',
        entityId: id,
        toStatus: 'DRAFT',
      });
      return id;
    });
  }

  update(user: Principal, id: string, input: UpdateRequestDto): Promise<void> {
    return this.db.run(user.tenantId, async (tx) => {
      const request = await this.lockFor(tx, user, 'edit', id, input.version);
      const changed: CreateRequestDto = {
        type: request.type,
        title: input.title ?? request.title,
        teamId: input.teamId ?? request.teamId,
        categoryId: input.categoryId ?? request.categoryId,
        description: keep(input.description, request.description),
        supplier: keep(input.supplier, request.supplier),
        amountMinor: keep(input.amountMinor, toMinor(request.amountMinor)),
        spendDate: keep(input.spendDate, request.spendDate?.toISOString().slice(0, 10) ?? null),
        purchaseId: keep(input.purchaseId, request.purchaseId),
        customValues: input.customValues,
      };
      const content = await this.toContent(tx, user, changed, request);
      await this.save(tx, request, content);
    });
  }

  submit(user: Principal, id: string, version: number): Promise<void> {
    const { tenantId } = user;
    return this.db.run(tenantId, async (tx) => {
      const request = await this.lockFor(tx, user, 'submit', id, version);
      const { type, teamId, categoryId, purchaseId } = request;
      await this.assertUsable(tx, user, request);
      const customValues = await this.checkAnswers(tx, request);
      const { amountMinor, spendDate } = assertComplete(request);
      if (purchaseId) await this.assertPurchaseIsOpen(tx, request, purchaseId);

      const rules = await tx.approvalRule.findMany({
        where: { tenantId, isActive: true },
        include: { steps: { orderBy: { position: 'asc' } } },
      });
      const rule = pickRule(rules, { type, teamId, categoryId, amountMinor });
      if (!rule) throw new Error('The company has no default approval rule');
      const steps = rule.steps.map(({ type, userId }): Step => ({
        type,
        assigneeId: userId,
        origin: 'RULE',
      }));

      // Without enough money, somebody from finance must have a say.
      const { status: budgetStatus } = await this.budgets.getImpact(tx, tenantId, {
        teamId,
        spendDate,
        amountMinor: toMinor(amountMinor),
        purchaseId,
      });
      if (budgetStatus !== 'SUFFICIENT' && !steps.some(({ type }) => type === 'FINANCE')) {
        steps.push({ type: 'FINANCE', assigneeId: null, origin: 'BUDGET' });
      }

      const round = request.round + 1;
      await tx.approvalStep.createMany({
        data: steps.map((step, index) => ({
          ...step,
          tenantId,
          requestId: id,
          round,
          position: index + 1,
          status: index === 0 ? 'ACTIVE' : 'WAITING',
        })),
      });
      await this.save(tx, request, {
        customValues,
        round,
        status: 'PENDING_APPROVAL',
        submittedAt: new Date(),
      });
      await this.audit.record(tx, user, {
        action: 'request.submitted',
        entityType: 'request',
        entityId: id,
        fromStatus: request.status,
        toStatus: 'PENDING_APPROVAL',
        data: { round },
      });
      const [first] = steps;
      if (first) {
        await this.notifications.notify(tx, user, await this.findDeciders(tx, request, first), {
          type: 'APPROVAL_REQUESTED',
          requestId: id,
          data: { title: request.title },
        });
      }
    });
  }

  cancel(user: Principal, id: string, version: number): Promise<void> {
    const { tenantId } = user;
    return this.db.run(tenantId, async (tx) => {
      const request = await this.lockFor(tx, user, 'cancel', id, version);
      await tx.approvalStep.updateMany({
        where: { tenantId, requestId: id, status: { in: ['ACTIVE', 'WAITING'] } },
        data: { status: 'SKIPPED' },
      });
      await this.save(tx, request, { status: 'CANCELLED', resolvedAt: new Date() });
      await this.audit.record(tx, user, {
        action: 'request.cancelled',
        entityType: 'request',
        entityId: id,
        fromStatus: request.status,
        toStatus: 'CANCELLED',
      });
    });
  }

  private async lockFor(
    tx: TenantTx,
    user: Principal,
    action: RequestAction,
    id: string,
    version: number,
  ): Promise<Request> {
    const request = await lockVisibleRequest(tx, user, id);
    assertCan(user, action, request);
    if (request.version !== version) {
      throw new AppError('VERSION_CONFLICT', 'The request changed in the meantime.');
    }
    return request;
  }

  private async save(
    tx: TenantTx,
    { tenantId, id }: Request,
    data: Prisma.RequestUncheckedUpdateInput,
  ): Promise<void> {
    await tx.request.update({
      where: { tenantId_id: { tenantId, id } },
      data: { ...data, version: { increment: 1 } },
    });
  }

  /** A draft can be incomplete, but everything it refers to must exist and be reachable. */
  private async toContent(
    tx: TenantTx,
    user: Principal,
    input: CreateRequestDto,
    draft?: Request,
  ): Promise<RequestContent> {
    const { type, title, teamId, categoryId, purchaseId = null } = input;
    await this.assertUsable(tx, user, { type, teamId, categoryId, purchaseId });
    const form = await this.forms.findCurrent(tx, user.tenantId, type, categoryId);
    return {
      title,
      teamId,
      categoryId,
      purchaseId,
      description: input.description || null,
      supplier: input.supplier ?? null,
      amountMinor: input.amountMinor ?? null,
      spendDate: input.spendDate ? new Date(input.spendDate) : null,
      formVersionId: form.id,
      customValues: await this.toAnswers(tx, form, input.customValues, draft),
    };
  }

  private async toAnswers(
    tx: TenantTx,
    form: FormVersionDto,
    input: Record<string, unknown> | undefined,
    draft: Request | undefined,
  ): Promise<CustomValues> {
    const { fields } = form;
    if (draft && draft.formVersionId !== form.id) {
      // The person answered another form: only what fits in this one survives.
      const { tenantId, formVersionId } = draft;
      const previous = await tx.formVersion.findUniqueOrThrow({
        where: { tenantId_id: { tenantId, id: formVersionId } },
      });
      const answers = initialValues(fields, {
        fields: previous.fields as unknown as FormField[],
        values: input ?? (draft.customValues as CustomValues),
      });
      return checkCustomValues(fields, answers, { requireAll: false }).values;
    }
    const answers =
      input ?? (draft?.customValues as CustomValues | undefined) ?? initialValues(fields, null);
    const { values, issues } = checkCustomValues(fields, answers, { requireAll: false });
    if (issues.length > 0) throw invalid(issues.map(toFieldError));
    return values;
  }

  private async assertUsable(
    tx: TenantTx,
    user: Principal,
    {
      type,
      teamId,
      categoryId,
      purchaseId,
    }: { type: RequestType; teamId: string; categoryId: string; purchaseId: string | null },
  ): Promise<void> {
    const { tenantId, userId } = user;
    const isMember = await tx.teamMember.count({
      where: { tenantId, teamId, userId, team: { archivedAt: null } },
    });
    const isCategoryActive = await tx.category.count({
      where: { tenantId, id: categoryId, archivedAt: null },
    });
    const isPurchaseVisible =
      !purchaseId ||
      (type === 'EXPENSE' &&
        (await tx.request.count({
          where: { AND: [{ id: purchaseId, type: 'PURCHASE', teamId }, visibleRequests(user)] },
        })));
    const errors = [
      ...(isMember ? [] : ['teamId']),
      ...(isCategoryActive ? [] : ['categoryId']),
      ...(isPurchaseVisible ? [] : ['purchaseId']),
    ].map((path) => ({ path, code: 'notAvailable' }));
    if (errors.length > 0) throw invalid(errors);
  }

  /** Also checks that nobody published another version since the draft was saved. */
  private async checkAnswers(tx: TenantTx, request: Request): Promise<CustomValues> {
    const { tenantId, id, type, categoryId, formVersionId } = request;
    const form = await this.forms.findCurrent(tx, tenantId, type, categoryId);
    if (form.id !== formVersionId) {
      throw new AppError('FORM_OUTDATED', 'There is a new version of the form.');
    }
    const files = await tx.attachment.groupBy({
      by: ['fieldKey'],
      where: { tenantId, requestId: id, fieldKey: { not: null } },
      _count: true,
    });
    const { values, issues } = checkCustomValues(
      form.fields,
      request.customValues as CustomValues,
      {
        requireAll: true,
        fileCounts: Object.fromEntries(
          files.map(({ fieldKey, _count }) => [fieldKey ?? '', _count]),
        ),
      },
    );
    if (issues.length > 0) throw invalid(issues.map(toFieldError));
    return values;
  }

  private async assertPurchaseIsOpen(
    tx: TenantTx,
    { tenantId }: Request,
    purchaseId: string,
  ): Promise<void> {
    const [purchase] = await tx.$queryRaw<{ status: string }[]>`
      SELECT status::text FROM requests
      WHERE tenant_id = ${tenantId}::uuid AND id = ${purchaseId}::uuid FOR UPDATE`;
    if (purchase?.status !== 'APPROVED') {
      throw new AppError('PURCHASE_NOT_AVAILABLE', 'The linked purchase does not admit expenses.');
    }
  }

  /** Without the admins who could only decide as a substitute. */
  private async findDeciders(tx: TenantTx, request: Request, step: Step): Promise<string[]> {
    const { tenantId, teamId } = request;
    if (step.assigneeId) return [step.assigneeId];
    const people = await tx.membership.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',
        ...(step.type === 'TEAM_MANAGER'
          ? { teams: { some: { teamId, isManager: true } } }
          : { permissions: { some: { permission: 'finance.review' } } }),
      },
      select: { userId: true },
    });
    return people.map(({ userId }) => userId);
  }
}

type RequestContent = Pick<
  Prisma.RequestUncheckedCreateInput,
  'description' | 'supplier' | 'amountMinor' | 'spendDate' | 'purchaseId'
> & {
  title: string;
  teamId: string;
  categoryId: string;
  formVersionId: string;
  customValues: CustomValues;
};

/** In a PATCH, a missing field stays as it was and `null` empties it. */
const keep = <T>(next: T | undefined, current: T): T => (next === undefined ? current : next);

const toFieldError = ({ key, code }: { key: string; code: string }): FieldError => ({
  path: `customValues.${key}`,
  code,
});

function assertComplete({ type, amountMinor, spendDate, supplier }: Request) {
  const errors: FieldError[] = [];
  if (amountMinor === null) errors.push({ path: 'amountMinor', code: 'required' });
  if (!supplier) errors.push({ path: 'supplier', code: 'required' });
  if (!spendDate) errors.push({ path: 'spendDate', code: 'required' });
  // "Today" ends 14 hours before UTC in the first time zone of the world.
  else if (type === 'EXPENSE' && spendDate.getTime() > Date.now() + 14 * HOUR_MS) {
    errors.push({ path: 'spendDate', code: 'future' });
  }
  if (errors.length > 0 || amountMinor === null || !spendDate) throw invalid(errors);
  return { amountMinor, spendDate };
}
