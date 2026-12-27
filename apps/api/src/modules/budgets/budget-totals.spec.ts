import { budgetTotals, reachedThreshold } from './budget-totals.js';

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
    consumedPercent: 100,
  });
  expect(budgetTotals(1_000, [{ type: 'CONSUME', amountMinor: 1_500 }])).toMatchObject({
    availableMinor: -500,
    consumedPercent: 150,
  });
});

test('finds the highest threshold reached, exactly at its percentage', () => {
  const reached = (consumed: number, amount = 10_000) =>
    reachedThreshold([70, 85, 100], amount, consumed);
  expect([reached(0), reached(6_999), reached(7_000), reached(9_999)]).toEqual([
    null,
    null,
    70,
    85,
  ]);
  expect([reached(10_000), reached(50_000)]).toEqual([100, 100]);
  expect([reached(0, 0), reached(1, 0)]).toEqual([null, 100]);
});
