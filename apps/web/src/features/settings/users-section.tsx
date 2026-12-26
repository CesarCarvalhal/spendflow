import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Panel } from '@/components/shared/panel';
import { QueryState } from '@/components/shared/states';
import { UserAvatar } from '@/components/shared/user-avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useOrganizationUsers } from '@/lib/api/hooks';
import { GRANTED_LABELS, ROLE_LABELS, USER_STATUS_LABELS } from '@/lib/labels';
import { InviteDialog } from './invite-dialog';

export function UsersSection() {
  const [isInviting, setInviting] = useState(false);
  return (
    <Panel
      title="Usuarios"
      flush
      action={
        <Button size="sm" onClick={() => setInviting(true)}>
          Invitar
        </Button>
      }
    >
      <QueryState query={useOrganizationUsers()}>
        {(items) => (
          <ul className="divide-y">
            {items.map((user) => (
              <li key={user.id}>
                <Link
                  to={`/settings/users/${user.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                >
                  <UserAvatar name={user.name} />
                  <span className="min-w-0 flex-1 basis-44">
                    <span className="block truncate text-sm font-medium">{user.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {user.teams.map(({ name }) => name).join(', ') || 'Sin equipo'}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    {user.grantedPermissions.map((permission) => (
                      <Badge key={permission} variant="outline">
                        {GRANTED_LABELS[permission]}
                      </Badge>
                    ))}
                    <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
                    {user.status !== 'ACTIVE' && (
                      <Badge variant="outline">{USER_STATUS_LABELS[user.status]}</Badge>
                    )}
                  </span>
                  <ChevronRight
                    aria-hidden
                    className="size-4 text-muted-foreground max-sm:hidden"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      {isInviting && <InviteDialog onClose={() => setInviting(false)} />}
    </Panel>
  );
}
