import { ArrowRight } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { Pagination } from '@/components/shared/pagination';
import { Panel } from '@/components/shared/panel';
import { SelectInput } from '@/components/shared/select-input';
import { QueryState } from '@/components/shared/states';
import { StatusBadge } from '@/components/shared/status-badge';
import { useAuditEvents, useOrganizationUsers } from '@/lib/api/hooks';
import { formatDateTime } from '@/lib/format';
import { actionLabel, actorName, ENTITY_LABELS } from '@/lib/labels';

const AUDIT_PAGE_SIZE = 20;
const ENTITY_OPTIONS = Object.entries(ENTITY_LABELS).map(([id, name]) => ({ id, name }));

export function AuditSection() {
  const [params, setParams] = useSearchParams();
  const users = useOrganizationUsers().data ?? [];
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const entityType = params.get('entityType') ?? '';
  const actorId = params.get('actorId') ?? '';
  const events = useAuditEvents({ page, pageSize: AUDIT_PAGE_SIZE, entityType, actorId });
  const change = (name: string, value: string) =>
    setParams(
      (current) => {
        // Any other filter starts again from the first page.
        if (name !== 'page') current.delete('page');
        if (value) current.set(name, value);
        else current.delete(name);
        return current;
      },
      { replace: true },
    );
  return (
    <Panel title="Auditoría" flush>
      <div className="grid gap-2 border-b px-5 py-3 sm:grid-cols-2">
        <SelectInput
          id="audit-entity"
          label="Filtrar por asunto"
          emptyLabel="Todos los asuntos"
          value={entityType}
          options={ENTITY_OPTIONS}
          onChange={(value) => change('entityType', value)}
        />
        <SelectInput
          id="audit-actor"
          label="Filtrar por persona"
          emptyLabel="Todas las personas"
          value={actorId}
          options={users}
          onChange={(value) => change('actorId', value)}
        />
      </div>
      <QueryState query={events}>
        {({ items, total }) =>
          items.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">No hay actividad que mostrar.</p>
          ) : (
            <>
              <ol className="divide-y">
                {items.map((event) => (
                  <li
                    key={event.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 text-sm"
                  >
                    <div className="min-w-0 flex-1 basis-60">
                      <p>
                        <span className="font-medium">{actorName(event.actor)}</span>{' '}
                        {actionLabel(event.action)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time>
                        {event.entityType === 'request' && (
                          <>
                            {' · '}
                            <Link
                              to={`/requests/${event.entityId}`}
                              className="underline underline-offset-4 hover:text-foreground"
                            >
                              Ver solicitud
                            </Link>
                          </>
                        )}
                      </p>
                    </div>
                    {event.fromStatus && event.toStatus && event.fromStatus !== event.toStatus && (
                      <span className="flex items-center gap-2">
                        <StatusBadge status={event.fromStatus} />
                        <ArrowRight
                          aria-label="pasa a"
                          className="size-3.5 text-muted-foreground"
                        />
                        <StatusBadge status={event.toStatus} />
                      </span>
                    )}
                  </li>
                ))}
              </ol>
              <Pagination
                page={page}
                pageSize={AUDIT_PAGE_SIZE}
                total={total}
                onChange={(next) => change('page', String(next))}
              />
            </>
          )
        }
      </QueryState>
    </Panel>
  );
}
