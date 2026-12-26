import { ChartPie, FileText, Users } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { BudgetBar, BudgetLegend } from '@/components/shared/budget-bar';
import { MemberList } from '@/components/shared/member-list';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { RequestRows } from '@/components/shared/request-list';
import { DetailState, EmptyState, QueryState } from '@/components/shared/states';
import { useBudgets, useRequests, useTeam } from '@/lib/api/hooks';
import type { Team } from '@/lib/api/types';
import { formatWholeMoney, today } from '@/lib/format';

function TeamContent({ team }: { team: Team }) {
  const requests = useRequests({ teamId: team.id, pageSize: 5 });
  const budgets = useBudgets(today());
  const { length } = team.members;
  return (
    <>
      <PageHeader
        title={team.name}
        description={`${length} ${length === 1 ? 'persona' : 'personas'}${team.isArchived ? ' · Archivado' : ''}`}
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
                  return <EmptyState icon={ChartPie} title="Sin presupuesto en este periodo" />;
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
            <MemberList members={team.members} />
          </Panel>
        </div>
      </div>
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
