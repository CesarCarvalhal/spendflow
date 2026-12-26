import { FileSearch, Paperclip, Undo2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { EmptyState, LoadingRows } from '@/components/shared/states';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { useRequest } from '@/lib/api/hooks';
import type { RequestDetail } from '@/lib/api/types';
import { formatDate, formatFileSize, formatMoney, formatRequestNumber } from '@/lib/format';
import { TYPE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { ApprovalSteps } from './approval-steps';
import { RequestActions } from './request-actions';
import { RequestHistory } from './request-history';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm break-words">{children}</dd>
    </div>
  );
}

function BudgetImpact({ request }: { request: RequestDetail }) {
  if (!request.budget) return null;
  const { availableMinor, status } = request.budget;
  const isPending = ['DRAFT', 'PENDING_APPROVAL', 'RETURNED'].includes(request.status);
  return (
    <Panel title={`Presupuesto de ${request.team.name}`}>
      <dl className="space-y-3 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Disponible ahora</dt>
          <dd className="font-medium tabular-nums">{formatMoney(availableMinor)}</dd>
        </div>
        {isPending && request.amountMinor !== null && (
          <div className="flex justify-between gap-3 border-t pt-3">
            <dt className="text-muted-foreground">Si se aprueba</dt>
            <dd
              className={cn(
                'font-medium tabular-nums',
                status === 'INSUFFICIENT' && 'text-destructive',
              )}
            >
              {formatMoney(availableMinor - request.amountMinor)}
            </dd>
          </div>
        )}
      </dl>
      {isPending && status === 'INSUFFICIENT' && (
        <p className="mt-3 text-xs text-muted-foreground">
          No alcanza. Finanzas tendrá que autorizar el exceso.
        </p>
      )}
    </Panel>
  );
}

function ReturnNotice({ request }: { request: RequestDetail }) {
  const event = request.history.find(({ action }) => action === 'RETURNED');
  if (request.status !== 'RETURNED' || !event) return null;
  return (
    <div className="flex gap-3 rounded-xl border border-warning/30 bg-warning/8 px-5 py-4 text-sm">
      <Undo2 aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
      <div>
        <p className="font-medium">{event.actor.name} la ha devuelto para corregir</p>
        <p className="mt-1">{event.comment}</p>
      </div>
    </div>
  );
}

function RequestContent({ request }: { request: RequestDetail }) {
  return (
    <>
      <PageHeader
        title={request.title}
        description={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="tabular-nums">
              {formatRequestNumber(request.number)} · {TYPE_LABELS[request.type]}
            </span>
            <StatusBadge status={request.status} currentStep={request.currentStep} />
          </div>
        }
        actions={<RequestActions request={request} />}
      />
      <ReturnNotice request={request} />
      <div className="grid items-start gap-4 lg:grid-cols-[1.8fr_1fr]">
        <div className="min-w-0 space-y-4">
          <Panel title="Datos de la solicitud">
            <p className="text-3xl font-semibold tracking-tight tabular-nums">
              {formatMoney(request.amountMinor)}
            </p>
            {request.description && (
              <p className="mt-2 max-w-prose text-sm text-pretty text-muted-foreground">
                {request.description}
              </p>
            )}
            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-t pt-5 md:grid-cols-3">
              <Field label="Solicitante">{request.requester.name}</Field>
              <Field label="Equipo">{request.team.name}</Field>
              <Field label="Categoría">{request.category.name}</Field>
              <Field label="Proveedor">{request.supplier ?? '—'}</Field>
              <Field
                label={request.type === 'PURCHASE' ? 'Fecha prevista de compra' : 'Fecha del gasto'}
              >
                {formatDate(request.spendDate)}
              </Field>
              {request.purchase && (
                <Field label="Compra vinculada">
                  <Link
                    to={`/requests/${request.purchase.id}`}
                    className="text-primary underline underline-offset-4"
                  >
                    {formatRequestNumber(request.purchase.number)} · {request.purchase.title}
                  </Link>
                </Field>
              )}
            </dl>
          </Panel>
          <Panel title="Documentos">
            {request.attachments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hay documentos adjuntos.</p>
            ) : (
              <ul className="space-y-2">
                {request.attachments.map((file) => (
                  <li key={file.id} className="flex items-center gap-2.5 text-sm">
                    <Paperclip aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{file.fileName}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatFileSize(file.sizeBytes)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Historial y comentarios">
            <RequestHistory request={request} />
          </Panel>
        </div>
        <div className="min-w-0 space-y-4 max-lg:order-first">
          {request.steps.length > 0 && (
            <Panel title="Aprobación">
              <ApprovalSteps steps={request.steps} />
            </Panel>
          )}
          <BudgetImpact request={request} />
        </div>
      </div>
    </>
  );
}

export function RequestPage() {
  const { id = '' } = useParams();
  const request = useRequest(id);
  if (request.data) return <RequestContent request={request.data} />;
  if (request.isPending) return <LoadingRows rows={6} />;
  return (
    <EmptyState
      icon={FileSearch}
      wholePage
      title="No encontramos esta solicitud"
      description="Puede que no exista o que no tengas acceso a ella."
      action={
        <Button asChild variant="outline">
          <Link to="/requests">Ver solicitudes</Link>
        </Button>
      }
    />
  );
}
