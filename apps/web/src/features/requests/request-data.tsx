import type { CustomValues } from '@spendflow/shared';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Panel } from '@/components/shared/panel';
import type { RequestDetail } from '@/lib/api/types';
import { formatDate, formatMoney, formatRequestNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AttachmentLinks } from './attachments';
import { answeredFields } from '@/lib/field-values';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm break-words whitespace-pre-line">{children}</dd>
    </div>
  );
}

/** What was asked for. The detail page and the last step of the form show the same. */
export function RequestData({ request }: { request: RequestDetail }) {
  const { type, purchase, formVersion, customValues, attachments } = request;
  const answers = answeredFields(formVersion.fields, customValues as CustomValues);
  return (
    <>
      <Panel title="Datos de la solicitud">
        <p className="text-3xl font-semibold tracking-tight tabular-nums">
          {formatMoney(request.amountMinor)}
        </p>
        {request.description && (
          <p className="mt-2 max-w-prose text-sm text-pretty whitespace-pre-line text-muted-foreground">
            {request.description}
          </p>
        )}
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 border-t pt-5 md:grid-cols-3">
          <Field label="Solicitante">{request.requester.name}</Field>
          <Field label="Equipo">{request.team.name}</Field>
          <Field label="Categoría">{request.category.name}</Field>
          <Field label="Proveedor">{request.supplier ?? '—'}</Field>
          <Field label={type === 'PURCHASE' ? 'Fecha prevista de compra' : 'Fecha del gasto'}>
            {formatDate(request.spendDate)}
          </Field>
          {purchase && (
            <Field label="Compra vinculada">
              <Link
                to={`/requests/${purchase.id}`}
                className="text-primary underline underline-offset-4"
              >
                {formatRequestNumber(purchase.number)} · {purchase.title}
              </Link>
            </Field>
          )}
        </dl>
        {answers.length > 0 && (
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 border-t pt-5 md:grid-cols-3">
            {answers.map(({ key, label, text }) => (
              <Field key={key} label={label}>
                {text}
              </Field>
            ))}
          </dl>
        )}
      </Panel>
      <Panel title="Documentos">
        {attachments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hay documentos adjuntos.</p>
        ) : (
          <AttachmentLinks requestId={request.id} files={attachments} />
        )}
      </Panel>
    </>
  );
}

/** Nothing once it is resolved: from then on the figures are those of the budget itself. */
export function BudgetImpact({ request }: { request: RequestDetail }) {
  if (!request.budget) return null;
  const { availableMinor, neededMinor, missingMinor, status } = request.budget;
  const isSent = request.status === 'PENDING_APPROVAL';
  const isAuthorized = request.steps.some(
    ({ authorizedOverrunMinor }) =>
      authorizedOverrunMinor !== null && authorizedOverrunMinor >= missingMinor,
  );
  const title = `Presupuesto de ${request.team.name}`;
  if (status === 'MISSING') {
    return (
      <Panel title={title}>
        <p className="text-sm text-pretty text-muted-foreground">
          {isSent
            ? 'No hay presupuesto para esa fecha. Hay que crearlo para poder aprobarla.'
            : 'No hay presupuesto para esa fecha. Se puede enviar, pero finanzas tendrá que revisarla.'}
        </p>
      </Panel>
    );
  }
  const isShort = status === 'INSUFFICIENT';
  return (
    <Panel title={title}>
      <dl className="space-y-3 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Disponible ahora</dt>
          <dd className="font-medium tabular-nums">{formatMoney(availableMinor)}</dd>
        </div>
        <div className="flex justify-between gap-3 border-t pt-3">
          <dt className="text-muted-foreground">Si se aprueba</dt>
          <dd className={cn('font-medium tabular-nums', isShort && 'text-destructive')}>
            {formatMoney(availableMinor - neededMinor)}
          </dd>
        </div>
      </dl>
      <p className="mt-4 text-xs text-pretty text-muted-foreground">
        {isShort
          ? isSent
            ? isAuthorized
              ? 'No alcanza, pero finanzas ya ha autorizado el exceso.'
              : 'No alcanza: finanzas tendrá que autorizar el exceso.'
            : 'No alcanza. Se puede enviar, pero finanzas tendrá que autorizar el exceso.'
          : 'Una solicitud pendiente no reserva dinero: solo cuenta cuando se aprueba.'}
      </p>
    </Panel>
  );
}
