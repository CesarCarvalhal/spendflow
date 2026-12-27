import { ChartPie, FileText, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { BudgetBar, BudgetLegend } from '@/components/shared/budget-bar';
import { BudgetDialog } from '@/components/shared/budget-dialog';
import { FormDialog } from '@/components/shared/form-dialog';
import { FormError } from '@/components/shared/form-error';
import { MemberList } from '@/components/shared/member-list';
import { NameDialog } from '@/components/shared/name-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { RequestRows } from '@/components/shared/request-list';
import { DetailState, EmptyState, QueryState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import {
  useBudgets,
  useRequests,
  useSaveTeam,
  useSession,
  useSetTeamArchived,
  useTeam,
} from '@/lib/api/hooks';
import type { Team } from '@/lib/api/types';
import { formatWholeMoney, today } from '@/lib/format';
import { TeamMembers } from './team-members';

function TeamActions({ team }: { team: Team }) {
  const [open, setOpen] = useState<'rename' | 'archive' | null>(null);
  const rename = useSaveTeam(team.id);
  const archive = useSetTeamArchived(team.id);
  const close = () => setOpen(null);
  if (team.isArchived) {
    return (
      <>
        <FormError error={archive.error} />
        <Button size="lg" disabled={archive.isPending} onClick={() => archive.mutate(false)}>
          Recuperar equipo
        </Button>
      </>
    );
  }
  return (
    <>
      <Button variant="outline" size="lg" onClick={() => setOpen('archive')}>
        Archivar
      </Button>
      <Button variant="outline" size="lg" onClick={() => setOpen('rename')}>
        Cambiar nombre
      </Button>
      {open === 'rename' && (
        <NameDialog
          title="Cambiar el nombre"
          name={team.name}
          mutation={rename}
          onSave={(name) => rename.mutate(name, { onSuccess: close })}
          onClose={close}
        />
      )}
      {open === 'archive' && (
        <FormDialog
          title={`Archivar ${team.name}`}
          description="No admitirá solicitudes nuevas. Las que ya tiene se conservan y puedes recuperarlo cuando quieras."
          confirm="Archivar"
          mutation={archive}
          onSubmit={() => archive.mutate(true, { onSuccess: close })}
          onClose={close}
        />
      )}
    </>
  );
}

function TeamContent({ team }: { team: Team }) {
  const requests = useRequests({ teamId: team.id, pageSize: 5 });
  const budgets = useBudgets(today());
  const { permissions } = useSession();
  const canManage = permissions.includes('org.manage');
  const [isAssigning, setAssigning] = useState(false);
  const { length } = team.members;
  return (
    <>
      <PageHeader
        title={team.name}
        description={`${length} ${length === 1 ? 'persona' : 'personas'}${team.isArchived ? ' · Archivado' : ''}`}
        actions={canManage && <TeamActions team={team} />}
      />
      <div className="grid items-start gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Panel title="Últimas solicitudes" flush>
          <QueryState query={requests}>
            {({ items }) =>
              items.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No hay solicitudes que puedas ver"
                  description="Aparecerán aquí las del equipo a las que tengas acceso."
                />
              ) : (
                <RequestRows requests={items} />
              )
            }
          </QueryState>
        </Panel>
        <div className="min-w-0 space-y-4">
          <Panel title="Presupuesto">
            <QueryState query={budgets}>
              {(items) => {
                const budget = items.find((item) => item.team.id === team.id);
                if (!budget) {
                  return (
                    <EmptyState
                      icon={ChartPie}
                      title="Sin presupuesto en este periodo"
                      action={
                        !team.isArchived &&
                        permissions.includes('budgets.manage') && (
                          <Button variant="outline" onClick={() => setAssigning(true)}>
                            Asignar presupuesto
                          </Button>
                        )
                      }
                    />
                  );
                }
                return (
                  <Link
                    to={`/budgets/${budget.id}`}
                    className="block space-y-3 rounded-md text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="block tabular-nums">
                      <span className="font-medium">{formatWholeMoney(budget.availableMinor)}</span>{' '}
                      <span className="text-muted-foreground">
                        disponibles de {formatWholeMoney(budget.amountMinor)}
                      </span>
                    </span>
                    <BudgetBar budget={budget} />
                    <BudgetLegend />
                  </Link>
                );
              }}
            </QueryState>
          </Panel>
          <Panel title="Personas" flush>
            {canManage && !team.isArchived ? (
              <TeamMembers team={team} />
            ) : (
              <MemberList members={team.members} />
            )}
          </Panel>
        </div>
      </div>
      {isAssigning && <BudgetDialog teamId={team.id} onClose={() => setAssigning(false)} />}
    </>
  );
}

export function TeamDetailPage() {
  const { id = '' } = useParams();
  return (
    <DetailState
      query={useTeam(id)}
      icon={Users}
      title="No encontramos este equipo"
      back={{ to: '/team', label: 'Ver equipos' }}
    >
      {(team) => <TeamContent team={team} />}
    </DetailState>
  );
}
