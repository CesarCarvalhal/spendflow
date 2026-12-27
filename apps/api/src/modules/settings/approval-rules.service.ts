import { Injectable } from '@nestjs/common';
import { toRef } from '../../common/dto.js';
import { AppError, type FieldError, invalid, notFound } from '../../common/errors.js';
import { toMinor } from '../../common/money.js';
import { type Page, type PageQuery, pageArgs, toPage } from '../../common/pagination.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { ApprovalRule, Prisma } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/principal.js';
import { lockTenant } from '../organization/locks.js';
import type { ApprovalRuleDto, SaveApprovalRuleDto } from './settings.dto.js';

const include = {
  team: true,
  category: true,
  steps: {
    include: { assignee: { select: { userId: true, name: true } } },
    orderBy: { position: 'asc' },
  },
} satisfies Prisma.ApprovalRuleInclude;

const toDto = (
  rule: Prisma.ApprovalRuleGetPayload<{ include: typeof include }>,
): ApprovalRuleDto => ({
  ...toRef(rule),
  priority: rule.priority,
  isDefault: rule.isDefault,
  isActive: rule.isActive,
  requestType: rule.requestType,
  team: rule.team && toRef(rule.team),
  category: rule.category && toRef(rule.category),
  aboveAmountMinor: toMinor(rule.aboveAmountMinor),
  steps: rule.steps.map(({ type, assignee }) => ({
    type,
    assignee: assignee && { id: assignee.userId, name: assignee.name },
  })),
});

/**
 * Requests copy the steps when they are sent, so changing a rule never touches them. Every change
 * locks the company: the order belongs to all the rules.
 */
@Injectable()
export class ApprovalRulesService {
  constructor(
    private readonly db: TenantDb,
    private readonly audit: AuditService,
  ) {}

  list({ tenantId }: Principal, query: PageQuery): Promise<Page<ApprovalRuleDto>> {
    const where = { tenantId };
    return this.db.run(tenantId, async (tx) => {
      const total = await tx.approvalRule.count({ where });
      const rules = await tx.approvalRule.findMany({
        where,
        include,
        // The default rule is the last resort, whatever its number.
        orderBy: [{ isDefault: 'asc' }, { priority: 'asc' }],
        ...pageArgs(query),
      });
      return toPage(rules.map(toDto), total, query);
    });
  }

  /** Goes after the others, so it does not take requests from them by surprise. */
  create(actor: Principal, input: SaveApprovalRuleDto): Promise<ApprovalRuleDto> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      await lockTenant(tx, tenantId);
      await this.assertUsable(tx, tenantId, input, false);
      const { _max } = await tx.approvalRule.aggregate({
        where: { tenantId },
        _max: { priority: true },
      });
      const { id } = await tx.approvalRule.create({
        data: { ...toConditions(input), tenantId, priority: (_max.priority ?? 0) + 1 },
      });
      await this.saveSteps(tx, tenantId, id, input);
      const rule = await this.find(tx, tenantId, id);
      await this.record(tx, actor, 'approval_rule.created', id, toSnapshot(rule));
      return rule;
    });
  }

  update(actor: Principal, id: string, input: SaveApprovalRuleDto): Promise<ApprovalRuleDto> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      const { isDefault } = await this.lock(tx, tenantId, id);
      await this.assertUsable(tx, tenantId, input, isDefault);
      const before = await this.find(tx, tenantId, id);
      await tx.approvalRule.update({
        where: { tenantId_id: { tenantId, id } },
        data: toConditions(input),
      });
      await tx.approvalRuleStep.deleteMany({ where: { tenantId, ruleId: id } });
      await this.saveSteps(tx, tenantId, id, input);
      const after = await this.find(tx, tenantId, id);
      await this.record(tx, actor, 'approval_rule.updated', id, {
        from: toSnapshot(before),
        to: toSnapshot(after),
      });
      return after;
    });
  }

  remove(actor: Principal, id: string): Promise<void> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      const { isDefault, name } = await this.lock(tx, tenantId, id);
      if (isDefault) throw new AppError('DEFAULT_REQUIRED', 'The default rule cannot be deleted.');
      await tx.approvalRule.delete({ where: { tenantId_id: { tenantId, id } } });
      await this.record(tx, actor, 'approval_rule.deleted', id, { name });
    });
  }

  reorder(actor: Principal, ids: string[]): Promise<void> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      await lockTenant(tx, tenantId);
      const rules = await tx.approvalRule.findMany({
        where: { tenantId },
        orderBy: { priority: 'asc' },
        select: { id: true, isDefault: true },
      });
      const current = rules.filter(({ isDefault }) => !isDefault).map(({ id }) => id);
      if (ids.length !== current.length || current.some((id) => !ids.includes(id))) {
        throw new AppError('VERSION_CONFLICT', 'The rules have changed.');
      }
      if (ids.every((id, index) => id === current[index])) return;
      const defaults = rules.filter(({ isDefault }) => isDefault).map(({ id }) => id);
      await tx.$executeRaw`SET CONSTRAINTS approval_rules_tenant_id_priority_key DEFERRED`;
      await tx.$executeRaw`
        UPDATE approval_rules AS rule SET priority = item.position, updated_at = now()
        FROM unnest(${[...ids, ...defaults]}::uuid[]) WITH ORDINALITY AS item (id, position)
        WHERE rule.tenant_id = ${tenantId}::uuid AND rule.id = item.id`;
      await this.audit.record(tx, actor, {
        action: 'approval_rule.reordered',
        entityType: 'organization',
        entityId: tenantId,
        data: { from: current, to: ids },
      });
    });
  }

  /** An active rule must work. One that is off can point to something that is no longer there. */
  private async assertUsable(
    tx: TenantTx,
    tenantId: string,
    { isActive, requestType, teamId, categoryId, aboveAmountMinor, steps }: SaveApprovalRuleDto,
    isDefault: boolean,
  ): Promise<void> {
    if (isDefault && !isActive) {
      throw new AppError('DEFAULT_REQUIRED', 'The default rule is always active.');
    }
    const errors: FieldError[] = [];
    if (isDefault) {
      const conditions = { requestType, teamId, categoryId, aboveAmountMinor };
      for (const [path, value] of Object.entries(conditions)) {
        if (value !== undefined && value !== null) errors.push({ path, code: 'notAllowed' });
      }
    }
    const archivedAt = isActive ? null : undefined;
    if (teamId && !(await tx.team.count({ where: { tenantId, id: teamId, archivedAt } }))) {
      errors.push({ path: 'teamId', code: 'notAvailable' });
    }
    if (
      categoryId &&
      !(await tx.category.count({ where: { tenantId, id: categoryId, archivedAt } }))
    ) {
      errors.push({ path: 'categoryId', code: 'notAvailable' });
    }
    const assigneeIds = steps.map(({ assigneeId }) => assigneeId ?? null);
    const people = await tx.membership.findMany({
      where: {
        tenantId,
        userId: { in: assigneeIds.filter((id) => id !== null) },
        ...(isActive && { status: 'ACTIVE', role: { not: 'EMPLOYEE' } }),
      },
      select: { userId: true },
    });
    const canDecide = new Set(people.map(({ userId }) => userId));
    const types = steps.map(({ type }) => type);
    steps.forEach(({ type }, index) => {
      const path = `steps.${index}.assigneeId`;
      const assigneeId = assigneeIds[index] ?? null;
      if (type !== 'SPECIFIC_USER') {
        if (assigneeId) errors.push({ path, code: 'notAllowed' });
        if (types.indexOf(type) < index) {
          errors.push({ path: `steps.${index}.type`, code: 'duplicate' });
        }
      } else if (!assigneeId) errors.push({ path, code: 'required' });
      else if (!canDecide.has(assigneeId)) errors.push({ path, code: 'notAvailable' });
      // Nobody decides two steps of the same request.
      else if (assigneeIds.indexOf(assigneeId) < index) errors.push({ path, code: 'duplicate' });
    });
    if (errors.length > 0) throw invalid(errors);
  }

  private async saveSteps(
    tx: TenantTx,
    tenantId: string,
    ruleId: string,
    { steps }: SaveApprovalRuleDto,
  ): Promise<void> {
    await tx.approvalRuleStep.createMany({
      data: steps.map(({ type, assigneeId }, index) => ({
        tenantId,
        ruleId,
        type,
        userId: assigneeId ?? null,
        position: index + 1,
      })),
    });
  }

  private async lock(tx: TenantTx, tenantId: string, id: string): Promise<ApprovalRule> {
    await lockTenant(tx, tenantId);
    const rule = await tx.approvalRule.findUnique({ where: { tenantId_id: { tenantId, id } } });
    if (!rule) throw notFound();
    return rule;
  }

  private async find(tx: TenantTx, tenantId: string, id: string): Promise<ApprovalRuleDto> {
    const where = { tenantId_id: { tenantId, id } };
    return toDto(await tx.approvalRule.findUniqueOrThrow({ where, include }));
  }

  private record(
    tx: TenantTx,
    actor: Principal,
    action: string,
    entityId: string,
    data: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record(tx, actor, { action, entityType: 'approval_rule', entityId, data });
  }
}

const toConditions = ({
  name,
  isActive,
  requestType = null,
  teamId = null,
  categoryId = null,
  aboveAmountMinor = null,
}: SaveApprovalRuleDto) => ({ name, isActive, requestType, teamId, categoryId, aboveAmountMinor });

/** Ids instead of names: the audit log does not keep personal data. */
const toSnapshot = (rule: ApprovalRuleDto) => ({
  name: rule.name,
  isActive: rule.isActive,
  requestType: rule.requestType,
  teamId: rule.team?.id ?? null,
  categoryId: rule.category?.id ?? null,
  aboveAmountMinor: rule.aboveAmountMinor,
  steps: rule.steps.map(({ type, assignee }) => ({ type, assigneeId: assignee?.id ?? null })),
});
