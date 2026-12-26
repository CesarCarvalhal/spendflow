import { Injectable } from '@nestjs/common';
import { toRef } from '../../common/dto.js';
import { notFound } from '../../common/errors.js';
import { type Page, pageArgs, toPage } from '../../common/pagination.js';
import { TenantDb } from '../../database/tenant-db.js';
import type { Category, Prisma } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/principal.js';
import type { CategoriesQuery, CategoryDto } from './settings.dto.js';

const toDto = (category: Category): CategoryDto => ({
  ...toRef(category),
  isArchived: category.archivedAt !== null,
});

@Injectable()
export class CategoriesService {
  constructor(
    private readonly db: TenantDb,
    private readonly audit: AuditService,
  ) {}

  list({ tenantId, permissions }: Principal, query: CategoriesQuery): Promise<Page<CategoryDto>> {
    const includeArchived = query.includeArchived && permissions.has('settings.manage');
    const where = { tenantId, ...(!includeArchived && { archivedAt: null }) };
    return this.db.run(tenantId, async (tx) => {
      const total = await tx.category.count({ where });
      const items = await tx.category.findMany({
        where,
        orderBy: { name: 'asc' },
        ...pageArgs(query),
      });
      return toPage(items.map(toDto), total, query);
    });
  }

  create(actor: Principal, name: string): Promise<CategoryDto> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      const category = await tx.category.create({ data: { tenantId, name } });
      await this.audit.record(tx, actor, {
        action: 'category.created',
        entityType: 'category',
        entityId: category.id,
        data: { name },
      });
      return toDto(category);
    });
  }

  rename(actor: Principal, id: string, name: string): Promise<CategoryDto> {
    return this.change(actor, id, 'category.renamed', ({ name: from }) =>
      from === name ? null : { data: { name }, audit: { from, to: name } },
    );
  }

  /** Archived categories stay on old requests but cannot be chosen for new ones. */
  setArchived(actor: Principal, id: string, isArchived: boolean): Promise<CategoryDto> {
    const action = isArchived ? 'category.archived' : 'category.unarchived';
    return this.change(actor, id, action, ({ archivedAt }) =>
      (archivedAt !== null) === isArchived
        ? null
        : { data: { archivedAt: isArchived ? new Date() : null } },
    );
  }

  private change(
    actor: Principal,
    id: string,
    action: string,
    decide: (before: Category) => {
      data: Prisma.CategoryUpdateInput;
      audit?: Prisma.InputJsonObject;
    } | null,
  ): Promise<CategoryDto> {
    const { tenantId } = actor;
    const where = { tenantId_id: { tenantId, id } };
    return this.db.run(tenantId, async (tx) => {
      const before = await tx.category.findUnique({ where });
      if (!before) throw notFound();
      const change = decide(before);
      if (!change) return toDto(before);
      const after = await tx.category.update({ where, data: change.data });
      await this.audit.record(tx, actor, {
        action,
        entityType: 'category',
        entityId: id,
        data: change.audit,
      });
      return toDto(after);
    });
  }
}
