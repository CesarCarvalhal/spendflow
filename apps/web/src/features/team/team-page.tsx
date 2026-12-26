import { Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { MemberList } from '@/components/shared/member-list';
import { NameDialog } from '@/components/shared/name-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { EmptyState, QueryState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { useSaveTeam, useSession, useTeams } from '@/lib/api/hooks';
import type { Team } from '@/lib/api/types';

const archivedLast = (a: Team, b: Team) => Number(a.isArchived) - Number(b.isArchived);

export function TeamPage() {
  const { permissions } = useSession();
  const canManage = permissions.includes('org.manage');
  const teams = useTeams(canManage);
  const navigate = useNavigate();
  const create = useSaveTeam();
  const [isCreating, setCreating] = useState(false);
  return (
    <>
      <PageHeader
        title="Equipo"
        description={
          canManage
            ? 'Todos los equipos de la empresa y quién los dirige.'
            : 'Tus equipos y quién aprueba en cada uno.'
        }
        actions={
          canManage && (
            <Button size="lg" onClick={() => setCreating(true)}>
              Nuevo equipo
            </Button>
          )
        }
      />
      <QueryState query={teams}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState
              icon={Users}
              title={canManage ? 'Todavía no hay equipos' : 'Todavía no perteneces a ningún equipo'}
            />
          ) : (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              {[...items].sort(archivedLast).map((team) => (
                <Panel
                  key={team.id}
                  title={team.isArchived ? `${team.name} (archivado)` : team.name}
                  className={team.isArchived ? 'opacity-70' : undefined}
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
      {isCreating && (
        <NameDialog
          title="Nuevo equipo"
          confirm="Crear equipo"
          mutation={create}
          onSave={(name) =>
            create.mutate(name, { onSuccess: ({ id }) => void navigate(`/team/${id}`) })
          }
          onClose={() => setCreating(false)}
        />
      )}
    </>
  );
}
