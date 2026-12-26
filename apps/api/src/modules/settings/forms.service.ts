import { Injectable } from '@nestjs/common';
import { toRef } from '../../common/dto.js';
import { notFound } from '../../common/errors.js';
import { type Page, type PageQuery, pageArgs, toPage } from '../../common/pagination.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { RequestType } from '../../generated/prisma/enums.js';
import type { Principal } from '../auth/principal.js';
import type { FormFieldDto } from './form-field.dto.js';
import type { FormDto, FormsQuery, FormVersionDto, ResolveFormQuery } from './settings.dto.js';

const versionInclude = {
  publishedBy: { select: { userId: true, name: true } },
} satisfies Prisma.FormVersionInclude;

const toVersionDto = (
  row: Prisma.FormVersionGetPayload<{ include: typeof versionInclude }>,
): FormVersionDto => ({
  id: row.id,
  formId: row.formId,
  version: row.version,
  isCurrent: row.isCurrent,
  fields: row.fields as unknown as FormFieldDto[],
  publishedBy: { id: row.publishedBy.userId, name: row.publishedBy.name },
  createdAt: row.createdAt.toISOString(),
});

/** Reading only: the editor that publishes versions belongs to phase 6. */
@Injectable()
export class FormsService {
  constructor(private readonly db: TenantDb) {}

  list({ tenantId }: Principal, query: FormsQuery): Promise<Page<FormDto>> {
    const where = { tenantId, requestType: query.type };
    return this.db.run(tenantId, async (tx) => {
      const total = await tx.form.count({ where });
      const forms = await tx.form.findMany({
        where,
        include: {
          versions: { where: { isCurrent: true } },
          categories: {
            select: { category: { select: { id: true, name: true } } },
            orderBy: { category: { name: 'asc' } },
          },
        },
        orderBy: [{ requestType: 'asc' }, { isDefault: 'desc' }, { name: 'asc' }],
        ...pageArgs(query),
      });
      return toPage(
        forms.map((form) => ({
          ...toRef(form),
          requestType: form.requestType,
          isDefault: form.isDefault,
          isActive: form.isActive,
          version: form.versions[0]?.version ?? 0,
          fieldCount: (form.versions[0]?.fields as unknown[] | undefined)?.length ?? 0,
          categories: form.categories.map(({ category }) => toRef(category)),
        })),
        total,
        query,
      );
    });
  }

  listVersions(
    { tenantId }: Principal,
    formId: string,
    query: PageQuery,
  ): Promise<Page<FormVersionDto>> {
    const where = { tenantId, formId };
    return this.db.run(tenantId, async (tx) => {
      const total = await tx.formVersion.count({ where });
      if (total === 0) throw notFound();
      const versions = await tx.formVersion.findMany({
        where,
        include: versionInclude,
        orderBy: { version: 'desc' },
        ...pageArgs(query),
      });
      return toPage(versions.map(toVersionDto), total, query);
    });
  }

  resolve({ tenantId }: Principal, query: ResolveFormQuery): Promise<FormVersionDto> {
    const { type, categoryId } = query;
    return this.db.run(tenantId, async (tx) => {
      const category = await tx.category.findUnique({
        where: { tenantId_id: { tenantId, id: categoryId }, archivedAt: null },
      });
      if (!category) throw notFound();
      return this.findCurrent(tx, tenantId, type, categoryId);
    });
  }

  /** The active form assigned to the category or, without one, the default of that type. */
  async findCurrent(
    tx: TenantTx,
    tenantId: string,
    requestType: RequestType,
    categoryId: string,
  ): Promise<FormVersionDto> {
    const assigned = await tx.formCategory.findUnique({
      where: {
        tenantId_requestType_categoryId: { tenantId, requestType, categoryId },
        form: { isActive: true },
      },
    });
    const form = assigned ? { id: assigned.formId } : { isDefault: true };
    const version = await tx.formVersion.findFirstOrThrow({
      where: { tenantId, isCurrent: true, form: { requestType, ...form } },
      include: versionInclude,
    });
    return toVersionDto(version);
  }
}
