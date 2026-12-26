import type { BudgetEntryType } from '../../generated/prisma/enums.js';

export interface EntrySum {
  type: BudgetEntryType;
  amountMinor: number;
}

/** Any consumption uses up a budget without amount. */
const percentOf = (consumedMinor: number, amountMinor: number): number => {
  if (amountMinor === 0) return consumedMinor > 0 ? 100 : 0;
  return Math.floor((consumedMinor * 100) / amountMinor);
};

/** Totals always come from the entries; they are never stored. */
export function budgetTotals(amountMinor: number, sums: EntrySum[]) {
  const sumOf = (type: BudgetEntryType) =>
    sums.filter((sum) => sum.type === type).reduce((total, sum) => total + sum.amountMinor, 0);
  const committedMinor = sumOf('COMMIT') - sumOf('RELEASE');
  const consumedMinor = sumOf('CONSUME');
  return {
    committedMinor,
    consumedMinor,
    availableMinor: amountMinor - committedMinor - consumedMinor,
    consumedPercent: percentOf(consumedMinor, amountMinor),
  };
}

/** The highest one, or null below all of them. Thresholds are whole percentages. */
export function reachedThreshold(
  thresholds: number[],
  amountMinor: number,
  consumedMinor: number,
): number | null {
  const percent = percentOf(consumedMinor, amountMinor);
  const reached = thresholds.filter((threshold) => threshold <= percent);
  return reached.length > 0 ? Math.max(...reached) : null;
}
