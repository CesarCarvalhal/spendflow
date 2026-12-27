import { Bell } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { EmptyState, QueryState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useMarkNotificationsRead, useNotifications, useUnreadCount } from '@/lib/api/hooks';
import type { AppNotification } from '@/lib/api/types';
import { formatDateTime } from '@/lib/format';
import { NOTIFICATION_LABELS } from '@/lib/labels';

const linkOf = ({ requestId, budgetId }: AppNotification) =>
  requestId ? `/requests/${requestId}` : `/budgets/${budgetId}`;

/** Mounted only while the panel is open, so the list is asked for when somebody looks. */
function NotificationList({ onOpen }: { onOpen: () => void }) {
  const notifications = useNotifications();
  const markRead = useMarkNotificationsRead();
  return (
    <QueryState query={notifications}>
      {(items) =>
        items.length === 0 ? (
          <EmptyState icon={Bell} title="No tienes avisos" />
        ) : (
          <ul className="max-h-96 divide-y overflow-y-auto">
            {items.map((item) => (
              <li key={item.id}>
                <Link
                  to={linkOf(item)}
                  onClick={() => {
                    onOpen();
                    if (!item.isRead) markRead.mutate(item.id);
                  }}
                  className="flex gap-3 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:bg-muted"
                >
                  <span
                    aria-hidden
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${item.isRead ? 'bg-border' : 'bg-info'}`}
                  />
                  <span className="min-w-0 text-sm">
                    <span className="block font-medium">
                      {NOTIFICATION_LABELS[item.type]}
                      {!item.isRead && <span className="sr-only"> (sin leer)</span>}
                    </span>
                    <span className="block truncate text-muted-foreground">
                      {item.data.title}
                      {item.data.threshold && ` · Consumido el ${item.data.threshold} %`}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(item.createdAt)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      }
    </QueryState>
  );
}

export function Notifications() {
  const [open, setOpen] = useState(false);
  const unread = useUnreadCount().data ?? 0;
  const markRead = useMarkNotificationsRead();
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={unread > 0 ? `Avisos, ${unread} sin leer` : 'Avisos'}
          className="relative"
        >
          <Bell aria-hidden />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute top-1 right-1 size-2 rounded-full border border-card bg-destructive"
            />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Avisos"
        collisionPadding={16}
        className="w-[min(22rem,calc(100vw-2rem))] gap-0 p-0"
      >
        <div className="flex h-12 items-center justify-between border-b px-4">
          <h2 className="text-sm font-semibold">Avisos</h2>
          {unread > 0 && (
            <Button
              variant="ghost"
              size="sm"
              disabled={markRead.isPending}
              onClick={() => markRead.mutate(null)}
            >
              Marcar como leídos
            </Button>
          )}
        </div>
        <NotificationList onOpen={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
