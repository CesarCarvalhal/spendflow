import type { FieldType, FormField } from '@spendflow/shared';
import { expect, test } from 'vitest';
import { answeredFields, fromInputs, issueMessage, toInputs } from './field-values';

const field = (key: string, type: FieldType, extra: Partial<FormField> = {}): FormField => ({
  key,
  type,
  label: key.toUpperCase(),
  description: null,
  required: false,
  defaultValue: null,
  options: null,
  validation: null,
  visibleWhen: null,
  ...extra,
});
const options = [
  { key: 'a', label: 'Uno' },
  { key: 'b', label: 'Dos' },
];
const fields = [
  field('text', 'TEXT'),
  field('number', 'NUMBER'),
  field('money', 'MONEY'),
  field('date', 'DATE'),
  field('one', 'SELECT', { options }),
  field('many', 'MULTI_SELECT', { options }),
  field('box', 'BOOLEAN'),
  field('file', 'FILE'),
];
const values = {
  text: 'Hola',
  number: 1234.5,
  money: 120_050,
  date: '2026-03-01',
  one: 'a',
  many: ['a', 'b'],
  box: true,
};

test('what is saved comes back the same after passing through the controls', () => {
  expect(fromInputs(fields, toInputs(fields, values))).toEqual(values);
});

test('empty controls send nothing, and a wrong number is not lost in silence', () => {
  const empty = fromInputs(fields, toInputs(fields, {}));
  expect([empty.number, empty.money]).toEqual([undefined, undefined]);
  const wrong = fromInputs(fields, { number: 'tres', money: 'x' });
  expect([wrong.number, wrong.money]).toEqual([Number.NaN, Number.NaN]);
  expect(fromInputs(fields, { number: '1.000' }).number).toBe(1000);
});

test('the summary shows labels, not keys', () => {
  const shown = answeredFields(fields, values).map(({ label, text }) => [label, text]);
  expect(Object.fromEntries(shown)).toMatchObject({
    NUMBER: '1.234,5',
    ONE: 'Uno',
    MANY: 'Uno, Dos',
    BOX: 'Sí',
  });
  expect(shown).toHaveLength(7);
});

test('an answer to a hidden field is not shown', () => {
  const hidden = field('extra', 'TEXT', {
    visibleWhen: { field: 'box', operator: 'EQUALS', value: true },
  });
  const both = [field('box', 'BOOLEAN'), hidden];
  expect(answeredFields(both, { box: false, extra: 'x' })).toHaveLength(1);
});

test('messages say the limit of the field', () => {
  const people = field('f', 'NUMBER', { validation: { min: 1, max: 1000 } });
  expect(issueMessage(people, 'max')).toBe('El máximo es 1.000.');
  expect(issueMessage(field('f', 'TEXT', { validation: { max: 80 } }), 'max')).toBe(
    'Usa como máximo 80 caracteres.',
  );
  expect(issueMessage(field('f', 'FILE'), 'required')).toBe('Adjunta al menos un archivo.');
});
