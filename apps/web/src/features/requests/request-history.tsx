import { type FormEvent, useState } from 'react';
import { UserAvatar } from '@/components/shared/user-avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useCommentRequest } from '@/lib/api/hooks';
import type { RequestDetail } from '@/lib/api/types';
import { formatDateTime } from '@/lib/format';
import { HISTORY_LABELS } from '@/lib/labels';

function CommentForm({ requestId }: { requestId: string }) {
  const [text, setText] = useState('');
  const comment = useCommentRequest(requestId);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    comment.mutate(text.trim(), { onSuccess: () => setText('') });
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <Textarea
        aria-label="Comentario"
        placeholder="Escribe un comentario…"
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={2}
        maxLength={2000}
      />
      <div className="flex items-center justify-end gap-3">
        {comment.isError && (
          <p role="alert" className="text-sm text-destructive">
            No se ha podido enviar. Inténtalo de nuevo.
          </p>
        )}
        <Button type="submit" variant="outline" disabled={!text.trim() || comment.isPending}>
          Comentar
        </Button>
      </div>
    </form>
  );
}

export function RequestHistory({ request }: { request: RequestDetail }) {
  return (
    <div className="space-y-6">
      {request.allowedActions.includes('comment') && <CommentForm requestId={request.id} />}
      <ol className="space-y-5">
        {request.history.map((event) => (
          <li key={event.id} className="flex gap-3">
            <UserAvatar name={event.actor.name} />
            <div className="min-w-0 flex-1 pt-1 text-sm">
              <p>
                <span className="font-medium">{event.actor.name}</span>{' '}
                {HISTORY_LABELS[event.action]}{' '}
                <time dateTime={event.at} className="text-xs text-muted-foreground">
                  · {formatDateTime(event.at)}
                </time>
              </p>
              {event.comment && (
                <p className="mt-2 rounded-lg border bg-background px-3 py-2 break-words whitespace-pre-line">
                  {event.comment}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
