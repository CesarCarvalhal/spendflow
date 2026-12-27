import type { BudgetTotals } from '@/lib/api/types';
import { formatWholeMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

export function BudgetBar({
  budget,
}: {
  budget: BudgetTotals & { reachedThreshold?: number | null };
}) {
  const share = (minor: number) =>
    `${budget.amountMinor > 0 ? Math.min(100, (minor / budget.amountMinor) * 100) : 0}%`;
  return (
    <div
      role="img"
      aria-label={`Consumido ${formatWholeMoney(budget.consumedMinor)} y comprometido ${formatWholeMoney(budget.committedMinor)} de ${formatWholeMoney(budget.amountMinor)}`}
      className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-secondary"
    >
      <span
        className={cn('bg-primary', budget.reachedThreshold && 'bg-warning')}
        style={{ width: share(budget.consumedMinor) }}
      />
      <span className="bg-primary/35" style={{ width: share(budget.committedMinor) }} />
    </div>
  );
}

export function BudgetLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {[
        ['bg-primary', 'Consumido'],
        ['bg-primary/35', 'Comprometido'],
        ['border bg-secondary', 'Disponible'],
      ].map(([tone, label]) => (
        <span key={label} className="flex items-center gap-1.5">
          <span aria-hidden className={cn('size-2 rounded-full', tone)} />
          {label}
        </span>
      ))}
    </div>
  );
}
