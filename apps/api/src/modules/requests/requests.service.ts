import { Injectable } from '@nestjs/common';
import { toDay } from '../../common/dates.js';
import { toRef } from '../../common/dto.js';
import { notFound } from '../../common/errors.js';
import { toMinor } from '../../common/money.js';
import { type Page, pageArgs, toPage } from '../../common/pagination.js';
import { TenantDb } from '../../database/tenant-db.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Principal } from '../auth/principal.js';
import { visibleRequests } from './request-access.js';
import type { RequestDetailDto, RequestsQuery, RequestSummaryDto } from './requests.dto.js';

const person = { select: { userId: true, name: true } } as const;
const ref = { select: { id: true, name: true } } as const;

const summaryInclude = {
  requester: person,
  team: ref,
  category: ref,
  steps: { where: { status: 'ACTIVE' }, include: { assignee: person } },
} satisfies Prisma.RequestInclude;

const toPerson = ({ userId, name }: { userId: string; name: string }) => ({ id: userId, name });

function toSummaryDto(
  row: Prisma.RequestGetPayload<{ include: typeof summaryInclude }>,
): RequestSummaryDto {
  const active = row.steps.find(({ status }) => status === 'ACTIVE');
  return {
    id: row.id,
    number: row.number,
    type: row.type,
    status: row.status,
    title: row.title,
    supplier: row.supplier,
    amountMinor: toMinor(row.amountMinor),
    spendDate: toDay(row.spendDate),
    requester: toPerson(row.requester),
    team: toRef(row.team),
    category: toRef(row.category),
    currentStep: active
      ? {
          id: active.id,
          type: active.type,
          assignee: active.assignee && toPerson(active.assignee),
        }
      : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function matches(search: string): Prisma.RequestWhereInput {
  const contains = { contains: search, mode: 'insensitive' as const };
  const [, digits] = /^(?:SF-)?(\d{1,9})$/i.exec(search) ?? [];
  return {
    OR: [
      { title: contains },
      { supplier: contains },
      { requester: { name: contains } },
      ...(digits ? [{ number: Number(digits) }] : []),
    ],
  };
}

function toOrderBy(sort: RequestsQuery['sort']): Prisma.RequestOrderByWithRelationInput[] {
  const direction = sort.startsWith('-') ? 'desc' : 'asc';
  return sort.endsWith('createdAt')
    ? [{ createdAt: direction }, { id: direction }]
    : [{ amountMinor: { sort: direction, nulls: 'last' } }, { id: direction }];
}

/** Reading only: creating and sending arrive in phase 3, and decisions in phase 4. */
@Injectable()
export class RequestsService {
  constructor(private readonly db: TenantDb) {}

  list(user: Principal, query: RequestsQuery): Promise<Page<RequestSummaryDto>> {
    const { type, status, teamId, categoryId, requesterId, mine, from, to, search } = query;
    const where: Prisma.RequestWhereInput = {
      type,
      status,
      teamId,
      categoryId,
      requesterId,
      spendDate: { gte: from && new Date(from), lte: to && new Date(to) },
      AND: [
        visibleRequests(user),
        mine ? { requesterId: user.userId } : {},
        search ? matches(search) : {},
      ],
    };
    return this.db.run(user.tenantId, async (tx) => {
      const total = await tx.request.count({ where });
      const rows = await tx.request.findMany({
        where,
        include: summaryInclude,
        orderBy: toOrderBy(query.sort),
        ...pageArgs(query),
      });
      return toPage(rows.map(toSummaryDto), total, query);
    });
  }

  get(user: Principal, id: string): Promise<RequestDetailDto> {
    const { tenantId } = user;
    return this.db.run(tenantId, async (tx) => {
      const row = await tx.request.findFirst({
        where: { AND: [{ id }, visibleRequests(user)] },
        include: {
          ...summaryInclude,
          steps: {
            include: { assignee: person, decidedBy: person },
            orderBy: [{ round: 'asc' }, { position: 'asc' }],
          },
          attachments: { orderBy: { createdAt: 'asc' } },
          formVersion: true,
        },
      });
      if (!row) throw notFound();
      const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } });
      const purchase =
        row.purchaseId &&
        (await tx.request.findFirst({
          where: { AND: [{ id: row.purchaseId }, visibleRequests(user)] },
          select: { id: true, number: true, title: true },
        }));
      return {
        ...toSummaryDto(row),
        description: row.description,
        version: row.version,
        round: row.round,
        currency: tenant.currency,
        formVersion: {
          id: row.formVersion.id,
          formId: row.formVersion.formId,
          version: row.formVersion.version,
          fields: row.formVersion.fields as object[],
        },
        customValues: row.customValues as Record<string, unknown>,
        steps: row.steps.map((step) => ({
          id: step.id,
          round: step.round,
          position: step.position,
          type: step.type,
          origin: step.origin,
          status: step.status,
          assignee: step.assignee && toPerson(step.assignee),
          decidedBy: step.decidedBy && toPerson(step.decidedBy),
          decidedAt: step.decidedAt?.toISOString() ?? null,
        })),
        attachments: row.attachments.map((file) => ({
          id: file.id,
          fieldKey: file.fieldKey,
          fileName: file.fileName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
        })),
        purchase: purchase || null,
      };
    });
  }
}
