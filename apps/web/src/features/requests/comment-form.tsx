import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { errorMessage } from '@/lib/api/error-message';
import { useAddComment } from '@/lib/api/hooks';

export function CommentForm({ requestId }: { requestId: string }) {
  const [body, setBody] = useState('');
  const comment = useAddComment(requestId);
  const text = body.trim();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text && !comment.isPending) comment.mutate(text, { onSuccess: () => setBody('') });
  };

  return (
    <form onSubmit={submit} className="mb-6 space-y-2 border-b pb-6">
      <Label htmlFor="comment">Añadir un comentario</Label>
      <Textarea
        id="comment"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={2}
        maxLength={2000}
        aria-describedby="comment-hint"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p id="comment-hint" className="text-xs text-muted-foreground">
          Lo verá quien pueda consultar la solicitud. No se puede editar ni borrar.
        </p>
        <Button type="submit" variant="outline" disabled={!text || comment.isPending}>
          {comment.isPending ? 'Enviando…' : 'Comentar'}
        </Button>
      </div>
      {comment.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(comment.error)}
        </p>
      )}
    </form>
  );
}
