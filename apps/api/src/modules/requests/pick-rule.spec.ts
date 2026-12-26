import { pickRule } from './pick-rule.js';

const any = { requestType: null, teamId: null, categoryId: null, aboveAmountMinor: null };
const rules = [
  { ...any, name: 'default', isDefault: true, priority: 1 },
  { ...any, name: 'over 300', isDefault: false, priority: 3, aboveAmountMinor: 30_000n },
  { ...any, name: 'over 1000', isDefault: false, priority: 2, aboveAmountMinor: 100_000n },
  {
    ...any,
    name: 'travel expenses of sales',
    isDefault: false,
    priority: 4,
    requestType: 'EXPENSE' as const,
    teamId: 'sales',
    categoryId: 'travel',
  },
];
const request = { type: 'PURCHASE' as const, teamId: 'it', categoryId: 'hardware' };

test.each([
  [30_000n, 'default'],
  [30_001n, 'over 300'],
  [100_000n, 'over 300'],
  [100_001n, 'over 1000'],
])('an amount of %s cents uses "%s"', (amountMinor, name) => {
  expect(pickRule(rules, { ...request, amountMinor })?.name).toBe(name);
});

test('every condition must match, and priority decides between several', () => {
  const travel = { type: 'EXPENSE' as const, teamId: 'sales', categoryId: 'travel' };
  expect(pickRule(rules, { ...travel, amountMinor: 1n })?.name).toBe('travel expenses of sales');
  expect(pickRule(rules, { ...travel, teamId: 'it', amountMinor: 1n })?.name).toBe('default');
  expect(pickRule(rules, { ...travel, amountMinor: 40_000n })?.name).toBe('over 300');
});
