import { type FormEvent, useState } from 'react';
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
import { useCancelRequest, useDecideRequest, useSession } from '@/lib/api/hooks';
import type { RequestDetail } from '@/lib/api/types';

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
} as const;
type Choice = keyof typeof COPY;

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
  const { title, description, confirm, decision } = COPY[choice];
  const isRequired = choice === 'return' || choice === 'reject';
  // Nobody decides two steps, so approving this one gives up the other.
  const hasLaterStep =
    choice === 'approve' &&
    request.steps.some(({ status, assignee }) => status === 'WAITING' && assignee?.id === user.id);
  const isPending = decide.isPending || cancel.isPending;
  const failure = decide.error ?? cancel.error;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isPending) return;
    const text = comment.trim();
    if (!decision) cancel.mutate(request, { onSuccess: onClose });
    else if (isRequired && !text) setError('Escribe un comentario para que se entienda el motivo.');
    else decide.mutate({ request, decision, comment: text || null }, { onSuccess: onClose });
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
            <p className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm">
              Tienes a tu nombre un paso posterior. Si apruebas este, ese tendrá que decidirlo otra
              persona de administración.
            </p>
          )}
          {decision && (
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
              variant={choice === 'reject' || choice === 'cancel' ? 'destructive' : 'default'}
              disabled={isPending}
            >
              {isPending ? 'Guardando…' : confirm}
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
        <Button variant="outline" size="lg" onClick={choose('cancel')}>
          Cancelar solicitud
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
