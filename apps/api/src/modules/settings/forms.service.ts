import { isDeepStrictEqual } from 'node:util';
import { Injectable } from '@nestjs/common';
import { checkFormDefinition } from '@spendflow/shared';
import { toRef } from '../../common/dto.js';
import { AppError, invalid, notFound } from '../../common/errors.js';
import { type Page, type PageQuery, pageArgs, toPage } from '../../common/pagination.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Form, Prisma } from '../../generated/prisma/client.js';
import type { RequestType } from '../../generated/prisma/enums.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/principal.js';
import type { FormFieldDto } from './form-field.dto.js';
import type {
  CreateFormDto,
  FormDto,
  FormsQuery,
  FormVersionDto,
  PublishFormDto,
  ResolveFormQuery,
  UpdateFormDto,
} from './settings.dto.js';

const formInclude = {
  versions: { where: { isCurrent: true } },
  categories: {
    select: { category: { select: { id: true, name: true } } },
    orderBy: { category: { name: 'asc' } },
  },
} satisfies Prisma.FormInclude;

const toFormDto = (form: Prisma.FormGetPayload<{ include: typeof formInclude }>): FormDto => ({
  ...toRef(form),
  requestType: form.requestType,
  isDefault: form.isDefault,
  isActive: form.isActive,
  version: form.versions[0]?.version ?? 0,
  fieldCount: (form.versions[0]?.fields as unknown[] | undefined)?.length ?? 0,
  categories: form.categories.map(({ category }) => toRef(category)),
});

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

@Injectable()
export class FormsService {
  constructor(
    private readonly db: TenantDb,
    private readonly audit: AuditService,
  ) {}

  list({ tenantId }: Principal, query: FormsQuery): Promise<Page<FormDto>> {
    const where = { tenantId, requestType: query.type };
    return this.db.run(tenantId, async (tx) => {
      const total = await tx.form.count({ where });
      const forms = await tx.form.findMany({
        where,
        include: formInclude,
        orderBy: [{ requestType: 'asc' }, { isDefault: 'desc' }, { name: 'asc' }],
        ...pageArgs(query),
      });
      return toPage(forms.map(toFormDto), total, query);
    });
  }

  /** Starts inactive, so nobody uses it before it is ready. */
  create(actor: Principal, { name, requestType, copyFromId }: CreateFormDto): Promise<FormDto> {
    const { tenantId, userId } = actor;
    return this.db.run(tenantId, async (tx) => {
      const source =
        copyFromId &&
        (await tx.formVersion.findFirst({
          where: { tenantId, formId: copyFromId, isCurrent: true },
        }));
      if (source === null) throw invalid([{ path: 'copyFromId', code: 'notAvailable' }]);
      const { id: formId } = await tx.form.create({
        data: { tenantId, name, requestType, isActive: false },
      });
      await tx.formVersion.create({
        data: {
          tenantId,
          formId,
          version: 1,
          fields: source ? (source.fields as Prisma.InputJsonArray) : [],
          isCurrent: true,
          publishedById: userId,
        },
      });
      await this.record(tx, actor, 'form.created', formId, {
        name,
        requestType,
        ...(copyFromId && { copyFromId }),
      });
      return this.find(tx, tenantId, formId);
    });
  }

  update(actor: Principal, id: string, input: UpdateFormDto): Promise<FormDto> {
    const { tenantId } = actor;
    return this.db.run(tenantId, async (tx) => {
      const form = await this.lock(tx, tenantId, id);
      const before = await this.find(tx, tenantId, id);
      const { name = form.name, isActive = form.isActive } = input;
      if (form.isDefault && !isActive) {
        throw new AppError('DEFAULT_REQUIRED', 'The default form is always active.');
      }
      if (name !== form.name || isActive !== form.isActive) {
        await tx.form.update({
          where: { tenantId_id: { tenantId, id } },
          data: { name, isActive },
        });
      }
      // Without an active form, its categories go back to the default one.
      const categoryIds = isActive ? input.categoryIds : [];
      if (categoryIds) await this.assign(tx, form, before, categoryIds);
      const after = await this.find(tx, tenantId, id);
      if (!isDeepStrictEqual(before, after)) {
        await this.record(tx, actor, 'form.updated', id, {
          from: toSnapshot(before),
          to: toSnapshot(after),
        });
      }
      return after;
    });
  }

  /** A version never changes: requests keep the one they were filled in with. */
  publish(
    actor: Principal,
    formId: string,
    { baseVersion, fields: input }: PublishFormDto,
  ): Promise<FormVersionDto> {
    const { tenantId, userId } = actor;
    const { fields, issues } = checkFormDefinition(input);
    if (issues.length > 0) throw invalid(issues);
    return this.db.run(tenantId, async (tx) => {
      await this.lock(tx, tenantId, formId);
      const current = await tx.formVersion.findFirstOrThrow({
        where: { tenantId, formId, isCurrent: true },
        include: versionInclude,
      });
      if (current.version !== baseVersion) {
        throw new AppError('VERSION_CONFLICT', 'Somebody published another version.');
      }
      if (isDeepStrictEqual(current.fields, fields)) return toVersionDto(current);
      await tx.formVersion.update({
        where: { tenantId_id: { tenantId, id: current.id } },
        data: { isCurrent: false },
      });
      const version = baseVersion + 1;
      const published = await tx.formVersion.create({
        data: {
          tenantId,
          formId,
          version,
          fields: fields as unknown as Prisma.InputJsonArray,
          isCurrent: true,
          publishedById: userId,
        },
        include: versionInclude,
      });
      await this.record(tx, actor, 'form.published', formId, {
        version,
        fieldCount: fields.length,
      });
      return toVersionDto(published);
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

  /** Each category has one form per request type, so it leaves the one it had. */
  private async assign(
    tx: TenantTx,
    { tenantId, id: formId, requestType, isDefault }: Form,
    { categories }: FormDto,
    categoryIds: string[],
  ): Promise<void> {
    if (isDefault && categoryIds.length > 0) {
      // It already gets every category without a form of its own.
      throw invalid([{ path: 'categoryIds', code: 'notAllowed' }]);
    }
    const current = new Set(categories.map(({ id }) => id));
    const added = categoryIds.filter((id) => !current.has(id));
    const available = await tx.category.count({
      where: { tenantId, id: { in: added }, archivedAt: null },
    });
    if (available < added.length) throw invalid([{ path: 'categoryIds', code: 'notAvailable' }]);
    await tx.formCategory.deleteMany({
      where: {
        tenantId,
        requestType,
        OR: [{ formId, categoryId: { notIn: categoryIds } }, { categoryId: { in: added } }],
      },
    });
    await tx.formCategory.createMany({
      data: added.map((categoryId) => ({ tenantId, requestType, formId, categoryId })),
    });
  }

  private async lock(tx: TenantTx, tenantId: string, id: string): Promise<Form> {
    await tx.$queryRaw`
      SELECT 1 FROM forms WHERE tenant_id = ${tenantId}::uuid AND id = ${id}::uuid FOR UPDATE`;
    const form = await tx.form.findUnique({ where: { tenantId_id: { tenantId, id } } });
    if (!form) throw notFound();
    return form;
  }

  private async find(tx: TenantTx, tenantId: string, id: string): Promise<FormDto> {
    const where = { tenantId_id: { tenantId, id } };
    return toFormDto(await tx.form.findUniqueOrThrow({ where, include: formInclude }));
  }

  private record(
    tx: TenantTx,
    actor: Principal,
    action: string,
    entityId: string,
    data: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record(tx, actor, { action, entityType: 'form', entityId, data });
  }
}

const toSnapshot = ({ name, isActive, categories }: FormDto) => ({
  name,
  isActive,
  categoryIds: categories.map(({ id }) => id),
});
