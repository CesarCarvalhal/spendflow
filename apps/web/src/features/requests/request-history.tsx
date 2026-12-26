import { QueryState } from '@/components/shared/states';
import { UserAvatar } from '@/components/shared/user-avatar';
import { useRequestHistory } from '@/lib/api/hooks';
import { formatDateTime } from '@/lib/format';
import { actionLabel, actorName } from '@/lib/labels';

export function RequestHistory({ requestId }: { requestId: string }) {
  return (
    <QueryState query={useRequestHistory(requestId)}>
      {({ items }) => (
        <ol className="space-y-5">
          {items.map(({ id, actor, action, comment, createdAt }) => (
            <li key={id} className="flex gap-3">
              <UserAvatar name={actorName(actor)} />
              <div className="min-w-0 flex-1 pt-1 text-sm">
                <p>
                  <span className="font-medium">{actorName(actor)}</span> {actionLabel(action)}{' '}
                  <time dateTime={createdAt} className="text-xs text-muted-foreground">
                    · {formatDateTime(createdAt)}
                  </time>
                </p>
                {comment && (
                  <p className="mt-2 rounded-lg border bg-background px-3 py-2 break-words whitespace-pre-line">
                    {comment}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </QueryState>
  );
}
