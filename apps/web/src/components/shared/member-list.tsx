import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import type { Team } from '@/lib/api/types';
import { UserAvatar } from './user-avatar';

type Member = Team['members'][number];

export function MemberList({
  members,
  actions,
}: {
  members: Member[];
  actions?: (member: Member) => ReactNode;
}) {
  return (
    <ul className="divide-y">
      {members.map((member) => (
        <li key={member.id} className="px-5 py-3">
          <div className="flex items-center gap-3">
            <UserAvatar name={member.name} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{member.name}</p>
              <p className="truncate text-xs text-muted-foreground">{member.email}</p>
            </div>
            {member.isManager && <Badge variant="secondary">Responsable</Badge>}
          </div>
          {actions && <div className="mt-1.5 -ml-2.5 flex flex-wrap pl-11">{actions(member)}</div>}
        </li>
      ))}
    </ul>
  );
}
