import { Users } from 'lucide-react';
import { Link } from 'react-router';
import { MemberList } from '@/components/shared/member-list';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { EmptyState, QueryState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { useSession, useTeams } from '@/lib/api/hooks';

export function TeamPage() {
  const { permissions } = useSession();
  const teams = useTeams();
  return (
    <>
      <PageHeader
        title="Equipo"
        description={
          permissions.includes('org.manage')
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
                    <Button asChild variant="ghost" size="sm">
                      <Link to={`/team/${team.id}`} aria-label={`Ver el equipo ${team.name}`}>
                        Ver equipo
                      </Link>
                    </Button>
                  }
                >
                  <MemberList members={team.members} />
                </Panel>
              ))}
            </div>
          )
        }
      </QueryState>
    </>
  );
}
