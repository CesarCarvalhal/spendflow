import { expect, test } from 'vitest';
import type { ApprovalRule } from '@/lib/api/types';
import {
  describeRule,
  ruleSchema,
  type RuleValues,
  toRuleInput,
  toRuleValues,
} from './approval-rule-schema';

const rule: ApprovalRule = {
  id: 'r',
  name: 'Compras grandes',
  priority: 1,
  isDefault: false,
  isActive: true,
  requestType: 'PURCHASE',
  team: { id: 't', name: 'Ingeniería' },
  category: null,
  aboveAmountMinor: 100_050,
  steps: [
    { type: 'TEAM_MANAGER', assignee: null },
    { type: 'SPECIFIC_USER', assignee: { id: 'u', name: 'Laura' } },
  ],
};

const errorsOf = (changes: Partial<RuleValues>) =>
  ruleSchema
    .safeParse({ ...toRuleValues(rule), ...changes })
    .error?.issues.map(({ path }) => path.join('.')) ?? [];

test('saving without touching anything keeps the rule', () => {
  expect(toRuleInput(ruleSchema.parse(toRuleValues(rule)))).toEqual({
    name: 'Compras grandes',
    isActive: true,
    requestType: 'PURCHASE',
    teamId: 't',
    categoryId: null,
    aboveAmountMinor: 100_050,
    steps: [
      { type: 'TEAM_MANAGER', assigneeId: null },
      { type: 'SPECIFIC_USER', assigneeId: 'u' },
    ],
  });
});

test('a person left over from another step type is not sent', () => {
  const values = { ...toRuleValues(rule), steps: [{ type: 'FINANCE' as const, assigneeId: 'u' }] };
  expect(toRuleInput(values).steps).toEqual([{ type: 'FINANCE', assigneeId: null }]);
});

test('each step has its own person, and the rest appear once', () => {
  const person = (assigneeId: string) => ({ type: 'SPECIFIC_USER' as const, assigneeId });
  const finance = { type: 'FINANCE' as const, assigneeId: '' };
  expect(errorsOf({ steps: [person('a'), finance, person('b')] })).toEqual([]);
  expect(errorsOf({ steps: [person(''), person('a'), person('a')] })).toEqual([
    'steps.0.assigneeId',
    'steps.2.assigneeId',
  ]);
  expect(errorsOf({ steps: [finance, finance] })).toEqual(['steps.1.type']);
  expect(errorsOf({ steps: [] })).toEqual(['steps']);
});

test('the amount is optional, but it has to be one', () => {
  expect(errorsOf({ amount: '' })).toEqual([]);
  expect(errorsOf({ amount: 'mil' })).toEqual(['amount']);
});

test('describes when it applies', () => {
  expect(describeRule(rule)).toMatch(/^Solo de tipo compra · Equipo Ingeniería · Más de 1\.000,50/);
  expect(describeRule({ ...rule, isDefault: true })).toBe('Cuando no se cumple ninguna otra');
  const open = { ...rule, requestType: null, team: null, aboveAmountMinor: null };
  expect(describeRule(open)).toBe('Todas las solicitudes');
});
