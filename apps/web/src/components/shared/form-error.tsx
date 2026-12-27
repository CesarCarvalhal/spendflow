import { errorMessage } from '@/lib/api/error-message';

/** What went wrong when saving. Nothing while there is no error. */
export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-pretty text-destructive">
      {errorMessage(error)}
    </p>
  );
}
