import { ChartPie } from 'lucide-react';
import { useParams } from 'react-router';
import { BudgetBar, BudgetLegend } from '@/components/shared/budget-bar';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { DetailState } from '@/components/shared/states';
import { ThresholdBadge } from '@/components/shared/threshold-badge';
import { useBudget } from '@/lib/api/hooks';
import type { Budget } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { BudgetDetails } from './budget-details';
import { BudgetFigures } from './budget-figures';

function Totals({ budget }: { budget: Budget }) {
  return (
    <Panel title="Situación actual" action={<BudgetLegend />}>
      <BudgetBar budget={budget} />
      <BudgetFigures totals={budget} />
      <p className="mt-5 text-xs text-muted-foreground">
        Comprometido son compras aprobadas que aún no tienen su gasto. Lo pendiente de aprobar no
        resta: solo se muestra para que lo tengas en cuenta.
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
            actions={<ThresholdBadge budget={budget} />}
          />
          <Totals budget={budget} />
          {budget.canSeeDetails && <BudgetDetails budget={budget} />}
        </>
      )}
    </DetailState>
  );
}
