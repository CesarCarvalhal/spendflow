import type { BudgetEntryType } from '../../generated/prisma/enums.js';

export interface EntrySum {
  type: BudgetEntryType;
  amountMinor: number;
}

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
    consumedPercent: amountMinor === 0 ? 0 : Math.floor((consumedMinor * 100) / amountMinor),
  };
}
