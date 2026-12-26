import { Bell } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { EmptyState, QueryState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useMarkNotificationsRead, useNotifications } from '@/lib/api/hooks';
import { formatDateTime } from '@/lib/format';

export function Notifications() {
  const [open, setOpen] = useState(false);
  const notifications = useNotifications();
  const markRead = useMarkNotificationsRead();
  const unread = notifications.data?.filter(({ read }) => !read).map(({ id }) => id) ?? [];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={unread.length > 0 ? `Avisos, ${unread.length} sin leer` : 'Avisos'}
          className="relative"
        >
          <Bell aria-hidden />
          {unread.length > 0 && (
            <span
              aria-hidden
              className="absolute top-1 right-1 size-2 rounded-full border border-card bg-destructive"
            />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        className="w-[min(22rem,calc(100vw-2rem))] gap-0 p-0"
      >
        <div className="flex h-12 items-center justify-between border-b px-4">
          <h2 className="text-sm font-semibold">Avisos</h2>
          {unread.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              disabled={markRead.isPending}
              onClick={() => markRead.mutate(unread)}
            >
              Marcar como leídos
            </Button>
          )}
        </div>
        <QueryState query={notifications}>
          {(items) =>
            items.length === 0 ? (
              <EmptyState icon={Bell} title="No tienes avisos" />
            ) : (
              <ul className="max-h-96 divide-y overflow-y-auto">
                {items.map((item) => (
                  <li key={item.id}>
                    <Link
                      to={`/requests/${item.requestId}`}
                      onClick={() => {
                        setOpen(false);
                        if (!item.read) markRead.mutate([item.id]);
                      }}
                      className="flex gap-3 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:bg-muted"
                    >
                      <span
                        aria-hidden
                        className={`mt-1.5 size-2 shrink-0 rounded-full ${item.read ? 'bg-border' : 'bg-info'}`}
                      />
                      <span className="min-w-0 text-sm">
                        <span className="block font-medium">
                          {item.title}
                          {!item.read && <span className="sr-only"> (sin leer)</span>}
                        </span>
                        <span className="block truncate text-muted-foreground">
                          {item.description}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatDateTime(item.at)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )
          }
        </QueryState>
      </PopoverContent>
    </Popover>
  );
}
