import { expect, test } from 'vitest';
import { countDone, nextStep, SCENARIOS, type Progress } from './scenarios';

const [laptop, taxi, trip] = SCENARIOS as [
  (typeof SCENARIOS)[number],
  (typeof SCENARIOS)[number],
  (typeof SCENARIOS)[number],
];
const at = (status: Progress['status'], approvedSteps = 0): Progress => ({ status, approvedSteps });
const who = (...args: Parameters<typeof nextStep>) => {
  const step = nextStep(...args);
  return typeof step === 'string' ? step : step.as;
};

test('the laptop goes through the four people', () => {
  expect(who(laptop, at('DRAFT'))).toBe('ana');
  expect([0, 1, 2].map((count) => who(laptop, at('PENDING_APPROVAL', count)))).toEqual([
    'carlos',
    'marta',
    'laura',
  ]);
  expect(who(laptop, at('APPROVED', 3))).toBe('finished');
  expect(countDone(laptop, at('PENDING_APPROVAL', 1))).toBe(2);
  expect(countDone(laptop, at('APPROVED', 3))).toBe(4);
});

test('the returned trip starts with the correction', () => {
  expect(who(trip, at('RETURNED'))).toBe('ana');
  expect(who(trip, at('PENDING_APPROVAL'))).toBe('carlos');
  expect(who(taxi, at('PENDING_APPROVAL'))).toBe('carlos');
});

test('leaving the path never leaves the visitor without a next step', () => {
  expect(who(laptop, at('REJECTED'))).toBe('stopped');
  expect(who(taxi, at('RETURNED'))).toBe('ana');
  expect(who(taxi, at('PENDING_APPROVAL', 1))).toBe('laura');
});
