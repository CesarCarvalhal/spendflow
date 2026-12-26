import { CircleCheck, FileText, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { BudgetBar, BudgetLegend } from '@/components/shared/budget-bar';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { RequestRows } from '@/components/shared/request-list';
import { StatCard } from '@/components/shared/stat-card';
import { EmptyState, LoadingRows, QueryState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { useBudgets, usePendingApprovals, useRequests, useSession } from '@/lib/api/hooks';
import type { Budget, RequestStatus } from '@/lib/api/types';
import { formatWholeMoney } from '@/lib/format';

const total = (budgets: Budget[] | undefined, key: 'availableMinor' | 'committedMinor') =>
  budgets ? formatWholeMoney(budgets.reduce((sum, budget) => sum + budget[key], 0)) : '…';

/** Only the total is needed, so ask for a single row. */
const useRequestCount = (status: RequestStatus, mine: boolean) =>
  useRequests({ status, mine, pageSize: 1 }).data?.total ?? '…';

function PanelLink({ to, children }: { to: string; children: string }) {
  return (
    <Button asChild variant="ghost" size="sm">
      <Link to={to}>{children}</Link>
    </Button>
  );
}

function BudgetsPanel() {
  const budgets = useBudgets();
  return (
    <Panel title="Presupuesto por equipo" action={<PanelLink to="/budgets">Ver todos</PanelLink>}>
      <QueryState query={budgets} loading={<LoadingRows rows={2} />}>
        {(items) => (
          <div className="space-y-5">
            {items.map((budget) => (
              <Link
                key={budget.id}
                to={`/budgets/${budget.id}`}
                className="block space-y-2 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium">{budget.team.name}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {formatWholeMoney(budget.availableMinor)} disponibles
                  </span>
                </span>
                <BudgetBar budget={budget} />
              </Link>
            ))}
            <BudgetLegend />
          </div>
        )}
      </QueryState>
    </Panel>
  );
}

function RecentRequests({ mine }: { mine: boolean }) {
  const requests = useRequests({ mine, pageSize: 5 });
  return (
    <Panel
      title={mine ? 'Tus últimas solicitudes' : 'Actividad reciente'}
      action={<PanelLink to="/requests">Ver todas</PanelLink>}
      flush
    >
      <QueryState query={requests}>
        {({ items }) =>
          items.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="Todavía no hay solicitudes"
              description="Pide una compra antes de gastar o registra un gasto que ya hayas pagado."
            />
          ) : (
            <RequestRows requests={items} />
          )
        }
      </QueryState>
    </Panel>
  );
}

function PendingApprovalsPanel() {
  const approvals = usePendingApprovals();
  return (
    <Panel
      title="Esperan tu decisión"
      action={<PanelLink to="/requests/pending">Ver todas</PanelLink>}
      flush
    >
      <QueryState query={approvals}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState
              icon={CircleCheck}
              title="Todo al día"
              description="No hay solicitudes esperando tu decisión."
            />
          ) : (
            <RequestRows requests={items.slice(0, 5)} />
          )
        }
      </QueryState>
    </Panel>
  );
}

function EmployeeStats() {
  const budgets = useBudgets();
  return (
    <>
      <StatCard
        label="En aprobación"
        value={useRequestCount('PENDING_APPROVAL', true)}
        hint="Solicitudes tuyas en curso"
        to="/requests?status=PENDING_APPROVAL"
      />
      <StatCard
        label="Devueltas"
        value={useRequestCount('RETURNED', true)}
        hint="Necesitan que las corrijas"
        to="/requests?status=RETURNED"
      />
      <StatCard
        label="Aprobadas"
        value={useRequestCount('APPROVED', true)}
        hint="Compras y gastos tuyos"
        to="/requests?status=APPROVED"
      />
      <StatCard
        label="Disponible en tu equipo"
        value={total(budgets.data, 'availableMinor')}
        hint="Presupuesto de este año"
        to="/budgets"
      />
    </>
  );
}

function ApproverStats() {
  const budgets = useBudgets();
  const approvals = usePendingApprovals();
  return (
    <>
      <StatCard
        label="Esperan tu decisión"
        value={approvals.data?.length ?? '…'}
        hint="Te toca aprobar, devolver o rechazar"
        to="/requests/pending"
      />
      <StatCard
        label="En aprobación"
        value={useRequestCount('PENDING_APPROVAL', false)}
        hint="Todas las que puedes consultar"
        to="/requests?status=PENDING_APPROVAL"
      />
      <StatCard
        label="Comprometido"
        value={total(budgets.data, 'committedMinor')}
        hint="Compras aprobadas sin ejecutar"
        to="/budgets"
      />
      <StatCard
        label="Disponible"
        value={total(budgets.data, 'availableMinor')}
        hint="Presupuesto de este año"
        to="/budgets"
      />
    </>
  );
}

export function OverviewPage() {
  const { user, role, permissions, organization } = useSession();
  const canDecide =
    permissions.includes('requests.decide') || permissions.includes('finance.review');
  const description =
    role === 'ADMIN'
      ? `Así van las compras y gastos de ${organization.name}.`
      : canDecide
        ? 'Lo que espera tu decisión y el presupuesto que tienes a mano.'
        : 'El estado de tus solicitudes y el presupuesto de tu equipo.';
  return (
    <>
      <PageHeader
        title={`Hola, ${user.name.split(' ')[0]}`}
        description={description}
        actions={
          <>
            <Button asChild variant="outline" size="lg">
              <Link to="/expenses/new">Registrar gasto</Link>
            </Button>
            <Button asChild size="lg">
              <Link to="/purchases/new">
                <Plus aria-hidden />
                Crear compra
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        {canDecide ? <ApproverStats /> : <EmployeeStats />}
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-4">
          {canDecide && <PendingApprovalsPanel />}
          <RecentRequests mine={role !== 'ADMIN'} />
        </div>
        <BudgetsPanel />
      </div>
    </>
  );
}
