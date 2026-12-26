import { ChartPie } from 'lucide-react';
import { useParams } from 'react-router';
import { BudgetBar, BudgetLegend } from '@/components/shared/budget-bar';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { DetailState } from '@/components/shared/states';
import { useBudget } from '@/lib/api/hooks';
import type { Budget } from '@/lib/api/types';
import { formatDate, formatWholeMoney } from '@/lib/format';

function Totals({ budget }: { budget: Budget }) {
  const figures = [
    ['Presupuesto', budget.amountMinor],
    ['Consumido', budget.consumedMinor],
    ['Comprometido', budget.committedMinor],
    ['Disponible', budget.availableMinor],
  ] as const;
  return (
    <Panel title="Situación actual" action={<BudgetLegend />}>
      <BudgetBar budget={budget} />
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-4">
        {figures.map(([label, minor]) => (
          <div key={label} className="flex flex-col justify-end">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-lg font-semibold tracking-tight tabular-nums">
              {formatWholeMoney(minor)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 text-xs text-muted-foreground">
        Comprometido son compras aprobadas que aún no tienen su gasto. Lo pendiente de aprobar no
        resta.
      </p>
    </Panel>
  );
}

export function BudgetPage() {
  const { id = '' } = useParams();
  return (
    <DetailState
      query={useBudget(id)}
      icon={ChartPie}
      title="No encontramos este presupuesto"
      back={{ to: '/budgets', label: 'Ver presupuestos' }}
    >
      {(budget) => (
        <>
          <PageHeader
            title={budget.team.name}
            description={`${budget.name} · Del ${formatDate(budget.startsOn)} al ${formatDate(budget.endsOn)}`}
          />
          <Totals budget={budget} />
        </>
      )}
    </DetailState>
  );
}
