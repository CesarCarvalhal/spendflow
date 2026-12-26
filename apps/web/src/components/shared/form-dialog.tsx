import type { FormEvent, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormError } from './form-error';

/** A dialog that saves something. Without children it only asks for confirmation. */
export function FormDialog({
  title,
  description,
  confirm = 'Guardar',
  isDestructive = false,
  mutation: { isPending, error },
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  description?: ReactNode;
  confirm?: string;
  isDestructive?: boolean;
  mutation: { isPending: boolean; error: unknown };
  /** The result is not used: `mutation` tells how it went. */
  onSubmit: (event: FormEvent<HTMLFormElement>) => unknown;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
        {...(!description && { 'aria-describedby': undefined })}
      >
        <form
          noValidate
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            // The page behind may be a form too.
            event.stopPropagation();
            if (!isPending) onSubmit(event);
          }}
        >
          <DialogHeader>
            <DialogTitle className="pr-8 leading-snug">{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          {children}
          <FormError error={error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Volver
            </Button>
            <Button
              type="submit"
              variant={isDestructive ? 'destructive' : 'default'}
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
