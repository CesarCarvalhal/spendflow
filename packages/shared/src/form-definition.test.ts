import { expect, test } from 'vitest';
import { checkFormDefinition, MAX_FIELDS } from './form-definition.js';
import type { FormField } from './form-fields.js';

const field = (changes: Partial<FormField> = {}): FormField => ({
  key: 'f_1',
  type: 'TEXT',
  label: 'Name',
  description: null,
  required: false,
  defaultValue: null,
  options: null,
  validation: null,
  visibleWhen: null,
  ...changes,
});
const options = [
  { key: 'o_1', label: 'One' },
  { key: 'o_2', label: 'Two' },
];
const select = field({ key: 'f_s', type: 'SELECT', options });
const multi = field({ key: 'f_m', type: 'MULTI_SELECT', options });
const box = field({ key: 'f_b', type: 'BOOLEAN' });

const issuesOf = (...fields: unknown[]) =>
  checkFormDefinition(fields).issues.map(({ path, code }) => `${path} ${code}`);

test('accepts every type and returns it clean', () => {
  const input = [
    field({ label: '  Name  ', validation: { min: 2, max: 10 }, defaultValue: 'Ana' }),
    field({ key: 'f_2', type: 'TEXTAREA', validation: {} }),
    field({ key: 'f_3', type: 'NUMBER', validation: { min: -1.5 }, defaultValue: 0 }),
    field({ key: 'f_4', type: 'MONEY', validation: { max: 100 }, defaultValue: 100 }),
    field({ key: 'f_5', type: 'DATE', validation: { min: '2027-01-01', max: '2027-01-01' } }),
    { ...select, defaultValue: 'o_1' },
    { ...multi, defaultValue: ['o_1', 'o_2'], validation: { min: 1, max: 2 } },
    { ...box, defaultValue: true },
    field({ key: 'f_6', type: 'FILE', validation: { max: 3 } }),
  ];
  const { fields, issues } = checkFormDefinition(input);
  expect(issues).toEqual([]);
  expect(fields[0]?.label).toBe('Name');
  expect(fields[1]?.validation).toBeNull();
  expect(checkFormDefinition([])).toEqual({ fields: [], issues: [] });
});

test.each([
  ['not a list', 'fields invalid'],
  [[field({ label: ' ' })], 'fields.0.label required'],
  [[field({ label: 'x'.repeat(121) })], 'fields.0.label max'],
  [[field({ key: '__proto__' })], 'fields.0.key invalid'],
  [[field({ key: 'constructor' })], 'fields.0.key invalid'],
  [[{ ...field(), extra: 1 }], 'fields.0 invalid'],
  [[{ ...field(), type: 'HTML' }], 'fields.0.type invalid'],
  [[field(), field()], 'fields.1.key duplicate'],
  [[field({ type: 'SELECT' })], 'fields.0.options required'],
  [[field({ type: 'SELECT', options: [] })], 'fields.0.options min'],
  [[field({ options })], 'fields.0.options invalid'],
  [
    [{ ...select, options: [options[0], { key: 'o_2', label: 'ONE' }] }],
    'fields.0.options.1.label duplicate',
  ],
  [[{ ...select, options: [options[0], options[0]] }], 'fields.0.options.1.key duplicate'],
])('rejects a wrong shape: %#', (input, issue) => {
  const { issues } = checkFormDefinition(input);
  expect(issues.map(({ path, code }) => `${path} ${code}`)).toContain(issue);
});

test('limits the number of fields', () => {
  const many = Array.from({ length: MAX_FIELDS + 1 }, (_, index) => field({ key: `f_${index}` }));
  expect(issuesOf(...many)).toEqual(['fields max']);
  expect(issuesOf(...many.slice(1))).toEqual([]);
});

test.each([
  [field({ validation: { min: 5, max: 4 } }), 'validation.max minAboveMax'],
  [field({ validation: { max: 501 } }), 'validation.max invalid'],
  [field({ validation: { min: '2027-01-01' } }), 'validation.min invalid'],
  [field({ type: 'DATE', validation: { min: '2027-02-30' } }), 'validation.min invalid'],
  [field({ type: 'MONEY', validation: { max: 1.5 } }), 'validation.max invalid'],
  [field({ type: 'FILE', validation: { min: 1 } }), 'validation.min invalid'],
  [{ ...multi, validation: { min: 3 } }, 'validation.min invalid'],
  [{ ...select, validation: { max: 1 } }, 'validation.max invalid'],
])('rejects limits that make no sense: %#', (input, issue) => {
  expect(issuesOf(input)).toEqual([`fields.0.${issue}`]);
});

test.each([
  field({ defaultValue: 3 }),
  field({ defaultValue: 'long', validation: { max: 3 } }),
  { ...select, defaultValue: 'o_9' },
  { ...multi, defaultValue: ['o_1', 'o_1'] },
  { ...box, defaultValue: 'true' },
  field({ type: 'FILE', defaultValue: 'a.pdf' }),
])('rejects a default the form would not accept: %#', (input) => {
  expect(issuesOf(input)).toEqual(['fields.0.defaultValue invalid']);
});

const when = (source: string, operator: string, value: unknown) => ({
  ...field(),
  visibleWhen: { field: source, operator, value },
});

test('accepts conditions on earlier closed answers', () => {
  expect(issuesOf(select, when('f_s', 'EQUALS', 'o_1'))).toEqual([]);
  expect(issuesOf(multi, when('f_m', 'CONTAINS', 'o_1'))).toEqual([]);
  expect(issuesOf(multi, when('f_m', 'NOT_EQUALS', ['o_1']))).toEqual([]);
  expect(issuesOf(box, when('f_b', 'EQUALS', true))).toEqual([]);
});

test.each([
  [[when('f_s', 'EQUALS', 'o_1'), select], 'fields.0.visibleWhen.field notEarlier'],
  [[when('f_1', 'EQUALS', 'o_1')], 'fields.0.visibleWhen.field notEarlier'],
  [[field({ key: 'f_t' }), when('f_t', 'EQUALS', 'x')], 'fields.1.visibleWhen.field invalid'],
  [[select, when('f_s', 'CONTAINS', 'o_1')], 'fields.1.visibleWhen.operator invalid'],
  [[select, when('f_s', 'EQUALS', 'gone')], 'fields.1.visibleWhen.value invalid'],
  [[box, when('f_b', 'EQUALS', 'true')], 'fields.1.visibleWhen.value invalid'],
])('rejects broken conditions: %#', (fields, issue) => {
  expect(issuesOf(...fields)).toEqual([issue]);
});
