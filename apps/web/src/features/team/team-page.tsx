import { Users } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { EmptyState, QueryState } from '@/components/shared/states';
import { UserAvatar } from '@/components/shared/user-avatar';
import { Badge } from '@/components/ui/badge';
import { useSession, useTeams } from '@/lib/api/hooks';

export function TeamPage() {
  const { permissions } = useSession();
  const teams = useTeams();
  const seesAll = permissions.includes('org.manage');
  return (
    <>
      <PageHeader
        title="Equipo"
        description={
          seesAll
            ? 'Todos los equipos de la empresa y quién los dirige.'
            : 'Tus equipos y quién aprueba en cada uno.'
        }
      />
      <QueryState query={teams}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState icon={Users} title="Todavía no perteneces a ningún equipo" />
          ) : (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              {items.map((team) => (
                <Panel
                  key={team.id}
                  title={team.name}
                  flush
                  action={
                    <span className="text-xs text-muted-foreground">
                      {team.members.length} {team.members.length === 1 ? 'persona' : 'personas'}
                    </span>
                  }
                >
                  <ul className="divide-y">
                    {team.members.map(({ user, isManager }) => (
                      <li key={user.id} className="flex items-center gap-3 px-5 py-3">
                        <UserAvatar name={user.name} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{user.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                        </div>
                        {isManager && <Badge variant="secondary">Responsable</Badge>}
                      </li>
                    ))}
                  </ul>
                </Panel>
              ))}
            </div>
          )
        }
      </QueryState>
    </>
  );
}
