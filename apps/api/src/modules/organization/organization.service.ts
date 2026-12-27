import { Injectable } from '@nestjs/common';
import { Env } from '../../config/env.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Tenant } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import { AccountsService } from '../auth/accounts.service.js';
import type { Principal } from '../auth/principal.js';
import type { OrganizationDto, UpdateOrganizationDto } from './organization.dto.js';

export interface NewOrganization {
  id: string;
  name: string;
  currency: string;
  admin: { name: string; email: string };
  /** Makes it a demo, which is deleted some time after this. */
  demoExpiresAt?: Date;
}

const toDto = ({ id, name, currency, budgetAlertThresholds }: Tenant): OrganizationDto => ({
  id,
  name,
  currency,
  budgetAlertThresholds,
});

@Injectable()
export class OrganizationService {
  constructor(
    private readonly db: TenantDb,
    private readonly accounts: AccountsService,
    private readonly audit: AuditService,
    private readonly env: Env,
  ) {}

  get({ tenantId }: Principal): Promise<OrganizationDto> {
    return this.db.run(tenantId, async (tx) =>
      toDto(await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } })),
    );
  }

  update(actor: Principal, changes: UpdateOrganizationDto): Promise<OrganizationDto> {
    const { tenantId } = actor;
    const { name, budgetAlertThresholds } = changes;
    if (name === undefined && budgetAlertThresholds === undefined) return this.get(actor);
    return this.db.run(tenantId, async (tx) => {
      const tenant = await tx.tenant.update({
        where: { id: tenantId },
        data: { name, budgetAlertThresholds: budgetAlertThresholds?.toSorted((a, b) => a - b) },
      });
      await this.audit.record(tx, actor, {
        action: 'organization.updated',
        entityType: 'organization',
        entityId: tenantId,
        data: { ...changes },
      });
      return toDto(tenant);
    });
  }

  /**
   * A company with what it needs to work: an invited admin, one form per request type and a
   * default approval rule. `tx` must already belong to the new id. Returns the admin's id.
   */
  async create(
    tx: TenantTx,
    { id, name, currency, admin, demoExpiresAt }: NewOrganization,
  ): Promise<string> {
    const isDemo = demoExpiresAt !== undefined;
    if (this.env.DEMO_MODE && !isDemo) throw new Error('A demo database only admits demos');
    const tenantId = id;
    await tx.tenant.create({ data: { id, name, currency, isDemo, demoExpiresAt } });
    const adminId = await this.accounts.findOrCreate(tx, admin.email);
    await tx.membership.create({
      data: { tenantId, userId: adminId, name: admin.name, email: admin.email, role: 'ADMIN' },
    });
    for (const [requestType, formName] of [
      ['PURCHASE', 'Compra general'],
      ['EXPENSE', 'Gasto general'],
    ] as const) {
      const form = await tx.form.create({
        data: { tenantId, requestType, name: formName, isDefault: true },
      });
      await tx.formVersion.create({
        data: {
          tenantId,
          formId: form.id,
          version: 1,
          fields: [],
          isCurrent: true,
          publishedById: adminId,
        },
      });
    }
    const rule = await tx.approvalRule.create({
      data: { tenantId, name: 'Regla por defecto', priority: 1, isDefault: true },
    });
    await tx.approvalRuleStep.create({
      data: { tenantId, ruleId: rule.id, position: 1, type: 'TEAM_MANAGER' },
    });
    return adminId;
  }
}
