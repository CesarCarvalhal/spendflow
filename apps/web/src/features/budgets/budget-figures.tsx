import type { BudgetTotals } from '@/lib/api/types';
import { formatWholeMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

/** The same five figures for one budget and for the whole company. */
export function BudgetFigures({ totals }: { totals: BudgetTotals }) {
  const figures = [
    ['Presupuesto', totals.amountMinor],
    ['Consumido', totals.consumedMinor],
    ['Comprometido', totals.committedMinor],
    ['Disponible', totals.availableMinor],
    ['Pendiente de aprobar', totals.pendingMinor],
  ] as const;
  return (
    <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-5">
      {figures.map(([label, minor]) => (
        <div key={label} className="flex flex-col justify-end">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd
            className={cn(
              'mt-1 text-lg font-semibold tracking-tight tabular-nums',
              minor < 0 && 'text-destructive',
            )}
          >
            {formatWholeMoney(minor)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
