import { ChartPie } from 'lucide-react';
import { Link } from 'react-router';
import { BudgetBar, BudgetLegend } from '@/components/shared/budget-bar';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { EmptyState, LoadingRows, QueryState } from '@/components/shared/states';
import { ThresholdBadge } from '@/components/shared/threshold-badge';
import { useBudgets, useBudgetsOverview, useSession } from '@/lib/api/hooks';
import type { Budget } from '@/lib/api/types';
import { formatWholeMoney, today } from '@/lib/format';
import { BudgetFigures } from './budget-figures';

function BudgetCard({ budget }: { budget: Budget }) {
  return (
    <Link
      to={`/budgets/${budget.id}`}
      className="space-y-5 rounded-xl border bg-card p-5 transition-colors outline-none hover:border-primary/30 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{budget.team.name}</h2>
          <p className="text-xs text-muted-foreground">{budget.name}</p>
        </div>
        <span className="text-sm text-muted-foreground tabular-nums">
          {budget.consumedPercent} % consumido
        </span>
      </div>
      <div>
        <p className="text-2xl font-semibold tracking-tight tabular-nums">
          {formatWholeMoney(budget.availableMinor)}
        </p>
        <p className="text-xs text-muted-foreground">
          disponibles de {formatWholeMoney(budget.amountMinor)}
        </p>
      </div>
      <BudgetBar budget={budget} />
      <ThresholdBadge budget={budget} />
    </Link>
  );
}

function CompanyTotals() {
  return (
    <Panel title="Toda la empresa, hoy">
      <QueryState query={useBudgetsOverview(today())} loading={<LoadingRows rows={2} />}>
        {(totals) => (
          <>
            <BudgetBar budget={totals} />
            <BudgetFigures totals={totals} />
          </>
        )}
      </QueryState>
    </Panel>
  );
}

export function BudgetsPage() {
  const { role, permissions } = useSession();
  const seesCompany =
    permissions.includes('finance.review') || permissions.includes('budgets.manage');
  const budgets = useBudgets();
  return (
    <>
      <PageHeader
        title="Presupuestos"
        description={
          role === 'EMPLOYEE' && !seesCompany
            ? 'Lo que queda disponible en tus equipos.'
            : 'Consumido, comprometido y disponible por equipo.'
        }
        actions={<BudgetLegend />}
      />
      {seesCompany && <CompanyTotals />}
      <QueryState query={budgets}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState icon={ChartPie} title="Tu equipo aún no tiene presupuesto" />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((budget) => (
                <BudgetCard key={budget.id} budget={budget} />
              ))}
            </div>
          )
        }
      </QueryState>
    </>
  );
}
