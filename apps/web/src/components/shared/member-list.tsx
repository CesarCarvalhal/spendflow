import { Badge } from '@/components/ui/badge';
import type { Team } from '@/lib/api/types';
import { UserAvatar } from './user-avatar';

export function MemberList({ members }: { members: Team['members'] }) {
  return (
    <ul className="divide-y">
      {members.map(({ id, name, email, isManager }) => (
        <li key={id} className="flex items-center gap-3 px-5 py-3">
          <UserAvatar name={name} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="truncate text-xs text-muted-foreground">{email}</p>
          </div>
          {isManager && <Badge variant="secondary">Responsable</Badge>}
        </li>
      ))}
    </ul>
  );
}
