import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Pagination } from '@/components/shared/pagination';
import { Panel } from '@/components/shared/panel';
import { QueryState } from '@/components/shared/states';
import { StatusBadge } from '@/components/shared/status-badge';
import { UserAvatar } from '@/components/shared/user-avatar';
import { Badge } from '@/components/ui/badge';
import {
  useApprovalRules,
  useAuditEvents,
  useCategories,
  useForms,
  useOrganizationSettings,
  useOrganizationUsers,
} from '@/lib/api/hooks';
import type { OrganizationUser } from '@/lib/api/types';
import { formatDateTime, formatWholeMoney } from '@/lib/format';
import {
  actionLabel,
  actorName,
  GRANTED_LABELS,
  ROLE_LABELS,
  STEP_LABELS,
  TYPE_LABELS,
} from '@/lib/labels';

const AUDIT_PAGE_SIZE = 20;

const USER_STATUS: Record<OrganizationUser['status'], string> = {
  ACTIVE: 'Activo',
  INVITED: 'Invitado',
  DISABLED: 'Desactivado',
};

export function GeneralSection() {
  const settings = useOrganizationSettings();
  return (
    <Panel title="Empresa">
      <QueryState query={settings}>
        {({ name, currency, budgetAlertThresholds }) => (
          <dl className="grid gap-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Nombre</dt>
              <dd className="mt-1 font-medium">{name}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Moneda</dt>
              <dd className="mt-1 font-medium">{currency}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted-foreground">Avisar cuando se consuma</dt>
              <dd className="mt-2 flex gap-2">
                {budgetAlertThresholds.map((threshold) => (
                  <Badge key={threshold} variant="outline" className="tabular-nums">
                    {threshold} %
                  </Badge>
                ))}
              </dd>
            </div>
          </dl>
        )}
      </QueryState>
    </Panel>
  );
}

export function UsersSection() {
  const users = useOrganizationUsers();
  return (
    <Panel title="Usuarios" flush>
      <QueryState query={users}>
        {(items) => (
          <ul className="divide-y">
            {items.map((user) => (
              <li key={user.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                <UserAvatar name={user.name} />
                <div className="min-w-0 flex-1 basis-44">
                  <p className="truncate text-sm font-medium">{user.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {user.teams.map(({ name }) => name).join(', ')}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {user.grantedPermissions.map((permission) => (
                    <Badge key={permission} variant="outline">
                      {GRANTED_LABELS[permission]}
                    </Badge>
                  ))}
                  <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
                  {user.status !== 'ACTIVE' && (
                    <Badge variant="outline">{USER_STATUS[user.status]}</Badge>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </Panel>
  );
}

export function CategoriesSection() {
  const categories = useCategories();
  return (
    <Panel title="Categorías" flush>
      <QueryState query={categories}>
        {(items) => (
          <ul className="divide-y text-sm">
            {items.map(({ id, name }) => (
              <li key={id} className="px-5 py-3">
                {name}
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </Panel>
  );
}

export function FormsSection() {
  const forms = useForms();
  return (
    <Panel title="Formularios" flush>
      <QueryState query={forms}>
        {(items) => (
          <ul className="divide-y">
            {items.map((form) => (
              <li key={form.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                <div className="min-w-0 flex-1 basis-44">
                  <p className="text-sm font-medium">{form.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {TYPE_LABELS[form.requestType]} · Versión {form.version} · {form.fieldCount}{' '}
                    campos adicionales
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {form.isDefault && <Badge variant="secondary">Por defecto</Badge>}
                  {form.categories.map(({ id, name }) => (
                    <Badge key={id} variant="outline">
                      {name}
                    </Badge>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </Panel>
  );
}

export function ApprovalRulesSection() {
  const rules = useApprovalRules();
  return (
    <Panel title="Reglas de aprobación" flush>
      <p className="border-b px-5 py-3 text-xs text-muted-foreground">
        Se aplica la primera regla que coincida, de arriba abajo.
      </p>
      <QueryState query={rules}>
        {(items) => (
          <ol className="divide-y">
            {items.map((rule) => (
              <li key={rule.id} className="space-y-3 px-5 py-4">
                <div>
                  <p className="text-sm font-medium">{rule.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {rule.aboveAmountMinor === null
                      ? 'Cuando no se cumple ninguna otra'
                      : `Importes superiores a ${formatWholeMoney(rule.aboveAmountMinor)}`}
                  </p>
                </div>
                <ol className="flex flex-wrap items-center gap-2">
                  {rule.steps.map(({ type, assignee }, index) => (
                    <li key={type} className="flex items-center gap-2">
                      {index > 0 && (
                        <ArrowRight aria-hidden className="size-3.5 text-muted-foreground" />
                      )}
                      <Badge variant="outline">
                        {STEP_LABELS[type]}
                        {assignee && ` · ${assignee.name}`}
                      </Badge>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
        )}
      </QueryState>
    </Panel>
  );
}

export function AuditSection() {
  const [page, setPage] = useState(1);
  const events = useAuditEvents(page, AUDIT_PAGE_SIZE);
  return (
    <Panel title="Auditoría" flush>
      <QueryState query={events}>
        {({ items, total }) =>
          items.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">Todavía no hay actividad.</p>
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
              <Pagination page={page} pageSize={AUDIT_PAGE_SIZE} total={total} onChange={setPage} />
            </>
          )
        }
      </QueryState>
    </Panel>
  );
}
