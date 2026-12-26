import { type FormEvent, type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { describeField, FormField } from '@/components/shared/form-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { errorMessage } from '@/lib/api/error-message';
import { useCancelRequest, useCloseRequest, useDecideRequest, useSession } from '@/lib/api/hooks';
import type { RequestDetail } from '@/lib/api/types';
import { formatMoney } from '@/lib/format';

const COPY = {
  approve: {
    title: 'Aprobar solicitud',
    description: 'Pasará al siguiente paso o quedará aprobada si este es el último.',
    confirm: 'Aprobar',
    decision: 'APPROVE',
  },
  return: {
    title: 'Devolver solicitud',
    description: 'Quien la pidió podrá corregirla y volver a enviarla. Explica qué debe cambiar.',
    confirm: 'Devolver',
    decision: 'RETURN',
  },
  reject: {
    title: 'Rechazar solicitud',
    description: 'La solicitud se cerrará y no se podrá volver a enviar. Explica el motivo.',
    confirm: 'Rechazar',
    decision: 'REJECT',
  },
  cancel: {
    title: 'Cancelar solicitud',
    description: 'La solicitud se cerrará y no se podrá volver a enviar.',
    confirm: 'Cancelar solicitud',
    decision: null,
  },
  /** The same action, once the money is committed. */
  callOff: {
    title: 'Cancelar compra',
    description:
      'Úsalo si la compra no se va a hacer. Se liberará el dinero comprometido. Explica el motivo.',
    confirm: 'Cancelar compra',
    decision: null,
  },
  close: {
    title: 'Cerrar compra',
    description: 'No admitirá más gastos. No se puede deshacer.',
    confirm: 'Cerrar compra',
    decision: null,
  },
} as const;
type Choice = keyof typeof COPY;

/** What approving means for the budget, when finance is the one who decides. */
function financeCheck(choice: Choice, { currentStep, budget }: RequestDetail) {
  const isFinance = choice === 'approve' && currentStep?.type === 'FINANCE';
  return {
    overrunMinor: isFinance && budget?.status === 'INSUFFICIENT' ? budget.missingMinor : null,
    lacksBudget: isFinance && budget?.status === 'MISSING',
  };
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-pretty">
      {children}
    </p>
  );
}

function ActionDialog({
  request,
  choice,
  onClose,
}: {
  request: RequestDetail;
  choice: Choice;
  onClose: () => void;
}) {
  const { user } = useSession();
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string>();
  const decide = useDecideRequest();
  const cancel = useCancelRequest();
  const close = useCloseRequest();
  const { title, description, confirm, decision } = COPY[choice];
  const { overrunMinor, lacksBudget } = financeCheck(choice, request);
  const isRequired =
    choice === 'return' || choice === 'reject' || choice === 'callOff' || overrunMinor !== null;
  const hasComment = decision !== null || choice === 'callOff';
  // Nobody decides two steps, so approving this one gives up the other.
  const hasLaterStep =
    choice === 'approve' &&
    request.steps.some(({ status, assignee }) => status === 'WAITING' && assignee?.id === user.id);
  const isPending = decide.isPending || cancel.isPending || close.isPending;
  const failure = decide.error ?? cancel.error ?? close.error;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isPending) return;
    const change = { request, comment: comment.trim() || null };
    const options = { onSuccess: onClose };
    if (isRequired && !change.comment) {
      setError('Escribe un comentario para que se entienda el motivo.');
    } else if (decision) {
      decide.mutate({ ...change, decision, authorizedOverrunMinor: overrunMinor }, options);
    } else if (choice === 'close') close.mutate(change, options);
    else cancel.mutate(change, options);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {hasLaterStep && (
            <Notice>
              Tienes a tu nombre un paso posterior. Si apruebas este, ese tendrá que decidirlo otra
              persona de administración.
            </Notice>
          )}
          {overrunMinor !== null && (
            <Notice>
              No alcanza el presupuesto. Si apruebas, autorizas que quede{' '}
              {formatMoney(overrunMinor)} por debajo de cero.
            </Notice>
          )}
          {lacksBudget && (
            <Notice>
              {request.team.name} no tiene presupuesto para esa fecha. Hay que crearlo antes de
              aprobar.
            </Notice>
          )}
          {choice === 'close' && !!request.committedMinor && (
            <Notice>
              Se liberarán {formatMoney(request.committedMinor)} que no se han gastado.
            </Notice>
          )}
          {hasComment && !lacksBudget && (
            <FormField
              id="decision-comment"
              label={isRequired ? 'Comentario' : 'Comentario (opcional)'}
              error={error}
            >
              <Textarea
                {...describeField('decision-comment', error)}
                value={comment}
                onChange={(event) => {
                  setComment(event.target.value);
                  setError(undefined);
                }}
                rows={3}
                maxLength={2000}
              />
            </FormField>
          )}
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(failure)}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Volver
            </Button>
            <Button
              type="submit"
              variant={
                choice === 'reject' || choice === 'cancel' || choice === 'callOff'
                  ? 'destructive'
                  : 'default'
              }
              disabled={isPending || lacksBudget}
            >
              {isPending ? 'Guardando…' : overrunMinor === null ? confirm : 'Autorizar y aprobar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Buttons come from `allowedActions`: the server decides, the interface only shows. */
export function RequestActions({ request }: { request: RequestDetail }) {
  // The request as it was when the dialog opened: nobody decides on something they have not seen.
  const [open, setOpen] = useState<{ choice: Choice; request: RequestDetail } | null>(null);
  const can = (action: RequestDetail['allowedActions'][number]) =>
    request.allowedActions.includes(action);
  const choose = (choice: Choice) => () => setOpen({ choice, request });
  return (
    <>
      {can('cancel') && (
        <Button
          variant="outline"
          size="lg"
          onClick={choose(request.status === 'APPROVED' ? 'callOff' : 'cancel')}
        >
          {request.status === 'APPROVED' ? 'Cancelar compra' : 'Cancelar solicitud'}
        </Button>
      )}
      {can('close') && (
        <Button size="lg" onClick={choose('close')}>
          Cerrar compra
        </Button>
      )}
      {can('edit') && (
        <Button asChild size="lg">
          <Link to={`/requests/${request.id}/edit`}>
            {request.status === 'RETURNED' ? 'Corregir y reenviar' : 'Seguir editando'}
          </Link>
        </Button>
      )}
      {can('reject') && (
        <Button variant="destructive" size="lg" onClick={choose('reject')}>
          Rechazar
        </Button>
      )}
      {can('return') && (
        <Button variant="outline" size="lg" onClick={choose('return')}>
          Devolver
        </Button>
      )}
      {can('approve') && (
        <Button size="lg" onClick={choose('approve')}>
          Aprobar
        </Button>
      )}
      {open && <ActionDialog {...open} onClose={() => setOpen(null)} />}
    </>
  );
}
