import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useCancelRequest, useDecideRequest } from '@/lib/api/hooks';
import type { RequestDetail } from '@/lib/api/types';

type Choice = 'approve' | 'return' | 'reject' | 'cancel';

const COPY = {
  approve: {
    title: 'Aprobar solicitud',
    description: 'Pasará al siguiente paso o quedará aprobada si este es el último.',
    confirm: 'Aprobar',
    decision: 'APPROVE',
  },
  return: {
    title: 'Devolver solicitud',
    description: 'Podrá corregirla y volver a enviarla. Explica qué hay que cambiar.',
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

function ActionDialog({
  requestId,
  choice,
  onClose,
}: {
  requestId: string;
  choice: Choice;
  onClose: () => void;
}) {
  const [comment, setComment] = useState('');
  const [missingComment, setMissingComment] = useState(false);
  const decide = useDecideRequest(requestId);
  const cancel = useCancelRequest(requestId);
  const { title, description, confirm, decision } = COPY[choice];
  const needsComment = choice === 'return' || choice === 'reject';
  const isPending = decide.isPending || cancel.isPending;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (needsComment && !comment.trim()) {
      setMissingComment(true);
    } else if (decision) {
      decide.mutate({ decision, comment: comment.trim() || null }, { onSuccess: onClose });
    } else {
      cancel.mutate(undefined, { onSuccess: onClose });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {decision && (
            <div className="space-y-2">
              <Label htmlFor="decision-comment">
                Comentario{!needsComment && <span className="font-normal"> (opcional)</span>}
              </Label>
              <Textarea
                id="decision-comment"
                value={comment}
                onChange={(event) => {
                  setComment(event.target.value);
                  setMissingComment(false);
                }}
                rows={3}
                maxLength={2000}
                aria-invalid={missingComment}
                aria-describedby={missingComment ? 'decision-error' : undefined}
              />
              {missingComment && (
                <p id="decision-error" role="alert" className="text-sm text-destructive">
                  Escribe un comentario para que se entienda el motivo.
                </p>
              )}
            </div>
          )}
          {(decide.isError || cancel.isError) && (
            <p role="alert" className="text-sm text-destructive">
              No se ha podido guardar. Inténtalo de nuevo.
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
  const [choice, setChoice] = useState<Choice | null>(null);
  const can = (action: RequestDetail['allowedActions'][number]) =>
    request.allowedActions.includes(action);
  return (
    <>
      {can('cancel') && (
        <Button variant="outline" size="lg" onClick={() => setChoice('cancel')}>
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
        <Button variant="destructive" size="lg" onClick={() => setChoice('reject')}>
          Rechazar
        </Button>
      )}
      {can('return') && (
        <Button variant="outline" size="lg" onClick={() => setChoice('return')}>
          Devolver
        </Button>
      )}
      {can('approve') && (
        <Button size="lg" onClick={() => setChoice('approve')}>
          Aprobar
        </Button>
      )}
      {choice && (
        <ActionDialog requestId={request.id} choice={choice} onClose={() => setChoice(null)} />
      )}
    </>
  );
}
