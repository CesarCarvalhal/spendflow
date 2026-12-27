import type { ReactNode } from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/** What links a control with its label, its help and its error. */
export const describeField = (id: string, error?: string) => ({
  id,
  'aria-invalid': Boolean(error),
  'aria-describedby': `${id}-message`,
});

/** Label, control and, below it, the error or the help. */
export function FormField({
  id,
  label,
  error,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string | null;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('min-w-0 space-y-2', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      <FieldMessage id={id} error={error} hint={hint} />
    </div>
  );
}

export function FieldMessage({
  id,
  error,
  hint,
}: {
  id: string;
  error?: string;
  hint?: string | null;
}) {
  if (error) {
    return (
      <p id={`${id}-message`} className="text-sm text-destructive">
        {error}
      </p>
    );
  }
  return (
    hint && (
      <p id={`${id}-message`} className="text-xs text-muted-foreground">
        {hint}
      </p>
    )
  );
}
