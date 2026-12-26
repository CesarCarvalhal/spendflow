import { ChartPie, ShoppingBag } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { BudgetBar, BudgetLegend } from '@/components/shared/budget-bar';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { RequestRows } from '@/components/shared/request-list';
import { EmptyState, LoadingRows } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { useBudget } from '@/lib/api/hooks';
import type { Budget, BudgetBreakdown } from '@/lib/api/types';
import { formatDate, formatMonth, formatWholeMoney } from '@/lib/format';

function Totals({ budget }: { budget: Budget }) {
  const figures = [
    ['Presupuesto', budget.amountMinor],
    ['Consumido', budget.consumedMinor],
    ['Comprometido', budget.committedMinor],
    ['Disponible', budget.availableMinor],
    ['Pendiente de aprobar', budget.pendingMinor],
  ] as const;
  return (
    <Panel title="Situación actual" action={<BudgetLegend />}>
      <BudgetBar budget={budget} />
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-5">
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
        Lo pendiente de aprobar es informativo: todavía no resta del disponible.
      </p>
    </Panel>
  );
}

function MonthlyChart({ months }: { months: BudgetBreakdown['byMonth'] }) {
  const highest = Math.max(1, ...months.map(({ amountMinor }) => amountMinor));
  return (
    <ol className="flex h-52 gap-2 sm:gap-4">
      {months.map(({ month, amountMinor }) => (
        <li key={month} className="flex min-w-0 flex-1 flex-col items-center gap-2 text-xs">
          <div className="flex w-full flex-1 flex-col items-center justify-end gap-1.5">
            <span className="tabular-nums">{formatWholeMoney(amountMinor)}</span>
            <span
              aria-hidden
              className="min-h-0.5 w-full max-w-14 rounded-t-md bg-primary"
              style={{ height: `${(amountMinor / highest) * 80}%` }}
            />
          </div>
          <span className="text-muted-foreground capitalize">{formatMonth(month)}</span>
        </li>
      ))}
    </ol>
  );
}

function CategoryChart({ categories }: { categories: BudgetBreakdown['byCategory'] }) {
  const highest = Math.max(1, ...categories.map(({ amountMinor }) => amountMinor));
  return (
    <ul className="space-y-4">
      {categories.map(({ category, amountMinor }) => (
        <li key={category.id} className="space-y-1.5 text-sm">
          <div className="flex justify-between gap-3">
            <span>{category.name}</span>
            <span className="font-medium tabular-nums">{formatWholeMoney(amountMinor)}</span>
          </div>
          <div aria-hidden className="h-1.5 rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${(amountMinor / highest) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function BudgetPage() {
  const { id = '' } = useParams();
  const { data: budget, isPending } = useBudget(id);
  if (isPending) return <LoadingRows rows={6} />;
  if (!budget) {
    return (
      <EmptyState
        icon={ChartPie}
        wholePage
        title="No encontramos este presupuesto"
        description="Puede que no exista o que no tengas acceso a él."
        action={
          <Button asChild variant="outline">
            <Link to="/budgets">Ver presupuestos</Link>
          </Button>
        }
      />
    );
  }
  const { breakdown } = budget;
  return (
    <>
      <PageHeader
        title={budget.team.name}
        description={`${budget.name} · Del ${formatDate(budget.startsOn)} al ${formatDate(budget.endsOn)}`}
      />
      <Totals budget={budget} />
      {breakdown && (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Panel title="Consumo mensual">
              <MonthlyChart months={breakdown.byMonth} />
            </Panel>
            <Panel title="Consumo por categoría">
              <CategoryChart categories={breakdown.byCategory} />
            </Panel>
          </div>
          <Panel title="Compras comprometidas" flush>
            {breakdown.commitments.length === 0 ? (
              <EmptyState icon={ShoppingBag} title="No hay compras comprometidas" />
            ) : (
              <RequestRows requests={breakdown.commitments} />
            )}
          </Panel>
        </>
      )}
    </>
  );
}
