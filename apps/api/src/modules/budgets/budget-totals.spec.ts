import { budgetTotals } from './budget-totals.js';

test('a linked expense replaces the commitment instead of adding to it', () => {
  expect(
    budgetTotals(100_000, [
      { type: 'COMMIT', amountMinor: 30_000 },
      { type: 'RELEASE', amountMinor: 30_000 },
      { type: 'CONSUME', amountMinor: 28_500 },
    ]),
  ).toEqual({
    committedMinor: 0,
    consumedMinor: 28_500,
    availableMinor: 71_500,
    consumedPercent: 28,
  });
});

test('handles budgets without entries, without amount and overrun', () => {
  expect(budgetTotals(5_000, [])).toMatchObject({ availableMinor: 5_000, consumedPercent: 0 });
  expect(budgetTotals(0, [{ type: 'CONSUME', amountMinor: 100 }])).toMatchObject({
    availableMinor: -100,
    consumedPercent: 0,
  });
  expect(budgetTotals(1_000, [{ type: 'CONSUME', amountMinor: 1_500 }])).toMatchObject({
    availableMinor: -500,
    consumedPercent: 150,
  });
});
