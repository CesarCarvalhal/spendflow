import { Injectable } from '@nestjs/common';
import { toRef } from '../../common/dto.js';
import { toMinor } from '../../common/money.js';
import { type Page, type PageQuery, pageArgs, toPage } from '../../common/pagination.js';
import { TenantDb } from '../../database/tenant-db.js';
import type { Principal } from '../auth/principal.js';
import type { ApprovalRuleDto } from './settings.dto.js';

/** Reading only: rules are edited from phase 6. */
@Injectable()
export class ApprovalRulesService {
  constructor(private readonly db: TenantDb) {}

  list({ tenantId }: Principal, query: PageQuery): Promise<Page<ApprovalRuleDto>> {
    const where = { tenantId };
    return this.db.run(tenantId, async (tx) => {
      const total = await tx.approvalRule.count({ where });
      const rules = await tx.approvalRule.findMany({
        where,
        include: {
          team: true,
          category: true,
          steps: {
            include: { assignee: { select: { userId: true, name: true } } },
            orderBy: { position: 'asc' },
          },
        },
        // The default rule is the last resort, whatever its number.
        orderBy: [{ isDefault: 'asc' }, { priority: 'asc' }],
        ...pageArgs(query),
      });
      return toPage(
        rules.map((rule) => ({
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
        })),
        total,
        query,
      );
    });
  }
}
