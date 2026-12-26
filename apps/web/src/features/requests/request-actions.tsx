import { useState } from 'react';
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
import { errorMessage } from '@/lib/api/error-message';
import { useCancelRequest } from '@/lib/api/hooks';
import type { RequestDetail } from '@/lib/api/types';

function CancelDialog({ request, onClose }: { request: RequestDetail; onClose: () => void }) {
  const cancel = useCancelRequest();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar solicitud</DialogTitle>
          <DialogDescription>
            La solicitud se cerrará y no se podrá volver a enviar.
          </DialogDescription>
        </DialogHeader>
        {cancel.isError && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(cancel.error)}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Volver
          </Button>
          <Button
            variant="destructive"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate(request, { onSuccess: onClose })}
          >
            {cancel.isPending ? 'Cancelando…' : 'Cancelar solicitud'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Buttons come from `allowedActions`: the server decides, the interface only shows. */
export function RequestActions({ request }: { request: RequestDetail }) {
  const [isCancelling, setCancelling] = useState(false);
  const { allowedActions } = request;
  return (
    <>
      {allowedActions.includes('cancel') && (
        <Button variant="outline" size="lg" onClick={() => setCancelling(true)}>
          Cancelar solicitud
        </Button>
      )}
      {allowedActions.includes('edit') && (
        <Button asChild size="lg">
          <Link to={`/requests/${request.id}/edit`}>
            {request.status === 'RETURNED' ? 'Corregir y reenviar' : 'Seguir editando'}
          </Link>
        </Button>
      )}
      {isCancelling && <CancelDialog request={request} onClose={() => setCancelling(false)} />}
    </>
  );
}
