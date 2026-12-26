import { expect, test } from 'vitest';
import { fillMonths } from './months';

test('fills the empty months of the period', () => {
  const filled = fillMonths({ startsOn: '2026-11-15', endsOn: '2027-02-01' }, [
    { month: '2026-12', consumedMinor: 500 },
  ]);
  expect(filled).toEqual([
    { month: '2026-11', consumedMinor: 0 },
    { month: '2026-12', consumedMinor: 500 },
    { month: '2027-01', consumedMinor: 0 },
    { month: '2027-02', consumedMinor: 0 },
  ]);
});

test('keeps an expense of a month outside the period', () => {
  const filled = fillMonths({ startsOn: '2027-01-01', endsOn: '2027-01-31' }, [
    { month: '2026-12', consumedMinor: 1 },
    { month: '2027-01', consumedMinor: 2 },
  ]);
  expect(filled.map(({ consumedMinor }) => consumedMinor)).toEqual([1, 2]);
});
