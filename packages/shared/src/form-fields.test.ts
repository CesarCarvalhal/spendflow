import { describe, expect, test } from 'vitest';
import {
  checkCustomValues,
  type FieldType,
  type FormField,
  initialValues,
  visibleFields,
} from './form-fields.js';

const field = (key: string, type: FieldType, extra: Partial<FormField> = {}): FormField => ({
  key,
  type,
  label: key,
  description: null,
  required: false,
  defaultValue: null,
  options: null,
  validation: null,
  visibleWhen: null,
  ...extra,
});
const options = ['a', 'b', 'c'].map((key) => ({ key, label: key }));

const issuesOf = (one: FormField, value: unknown, requireAll = true) =>
  checkCustomValues([one], { [one.key]: value }, { requireAll }).issues.map(({ code }) => code);

describe('values', () => {
  test.each<[FieldType, Partial<FormField>, unknown[], unknown[]]>([
    ['TEXT', { validation: { min: 2, max: 4 } }, ['ab', ' abcd '], ['a', 'abcde', 5, 'a\u0000b']],
    ['TEXTAREA', {}, ['one\ntwo'], ['x'.repeat(5001)]],
    ['NUMBER', { validation: { min: -1, max: 2.5 } }, [-1, 0, 2.5], [-2, 3, '1', Number.NaN]],
    ['MONEY', {}, [0, 1250], [-1, 12.5, 1e14]],
    [
      'DATE',
      { validation: { min: '2026-01-01', max: '2026-12-31' } },
      ['2026-01-01', '2026-12-31'],
      ['2025-12-31', '2027-01-01', '2026-02-30', 'soon'],
    ],
    ['SELECT', { options }, ['a'], ['z', ['a']]],
    [
      'MULTI_SELECT',
      { options, validation: { min: 2, max: 2 } },
      [['a', 'b']],
      [['a'], ['a', 'b', 'c'], ['a', 'a'], ['a', 'z'], 'a'],
    ],
    ['BOOLEAN', {}, [true, false], ['true', 1]],
  ])('%s', (type, extra, valid, invalid) => {
    const one = field('f', type, extra);
    for (const value of valid) expect([value, issuesOf(one, value)]).toEqual([value, []]);
    for (const value of invalid) expect([value, issuesOf(one, value).length]).toEqual([value, 1]);
  });

  test('tells apart what is missing, too small and too big', () => {
    const text = field('f', 'TEXT', { required: true, validation: { min: 2, max: 3 } });
    expect(['', '  ', null, undefined].flatMap((value) => issuesOf(text, value))).toEqual(
      Array(4).fill('required'),
    );
    expect(issuesOf(text, 'a')).toEqual(['min']);
    expect(issuesOf(text, 'abcd')).toEqual(['max']);
  });

  test('a required box must be ticked', () => {
    const box = field('f', 'BOOLEAN', { required: true });
    expect(issuesOf(box, false)).toEqual(['required']);
    expect(issuesOf(box, true)).toEqual([]);
  });

  test('a draft can be incomplete, but not wrong', () => {
    const amount = field('f', 'MONEY', { required: true });
    expect(issuesOf(amount, null, false)).toEqual([]);
    expect(issuesOf(amount, -5, false)).toEqual(['min']);
  });

  test('rejects unknown keys, also the ones of a file field', () => {
    const { issues } = checkCustomValues(
      [field('receipt', 'FILE')],
      { receipt: 'x', other: 1 },
      { requireAll: false },
    );
    expect(issues).toEqual([
      { key: 'receipt', code: 'unknown' },
      { key: 'other', code: 'unknown' },
    ]);
  });

  test('files are counted, not sent as values', () => {
    const receipt = field('receipt', 'FILE', { required: true, validation: { max: 1 } });
    const codes = (count: number, requireAll = true) =>
      checkCustomValues([receipt], {}, { requireAll, fileCounts: { receipt: count } }).issues.map(
        ({ code }) => code,
      );
    expect([codes(0), codes(0, false), codes(1), codes(2)]).toEqual([
      ['required'],
      [],
      [],
      ['max'],
    ]);
  });
});

describe('visibility', () => {
  const fields = [
    field('reason', 'SELECT', { options }),
    field('hotel', 'BOOLEAN', {
      visibleWhen: { field: 'reason', operator: 'EQUALS', value: 'a' },
    }),
    field('nights', 'NUMBER', {
      required: true,
      visibleWhen: { field: 'hotel', operator: 'EQUALS', value: true },
    }),
  ];
  const keys = (values: Record<string, unknown>) =>
    visibleFields(fields, values).map(({ key }) => key);

  test('follows the chain of conditions', () => {
    expect(keys({})).toEqual(['reason']);
    expect(keys({ reason: 'a' })).toEqual(['reason', 'hotel']);
    expect(keys({ reason: 'a', hotel: true })).toEqual(['reason', 'hotel', 'nights']);
    // Hotel is hidden, so its old answer does not count.
    expect(keys({ reason: 'b', hotel: true })).toEqual(['reason']);
  });

  test('a hidden field is not required and its answer is dropped', () => {
    expect(
      checkCustomValues(fields, { reason: 'b', hotel: true, nights: -1 }, { requireAll: true }),
    ).toEqual({ values: { reason: 'b' }, issues: [] });
  });

  test('NOT_EQUALS and CONTAINS', () => {
    const when = (operator: 'NOT_EQUALS' | 'CONTAINS', value: unknown) =>
      visibleFields(
        [
          field('source', 'MULTI_SELECT', { options }),
          field('target', 'TEXT', { visibleWhen: { field: 'source', operator, value: 'a' } }),
        ],
        { source: value },
      ).length === 2;
    expect(when('CONTAINS', ['b', 'a'])).toBe(true);
    expect(when('CONTAINS', ['b'])).toBe(false);
    expect(when('CONTAINS', undefined)).toBe(false);
    expect(when('NOT_EQUALS', undefined)).toBe(true);
  });
});

test('another form keeps the answers that fit and fills in the defaults', () => {
  const previous = {
    fields: [field('same', 'TEXT'), field('changed', 'TEXT'), field('gone', 'TEXT')],
    values: { same: 'kept', changed: 'x', gone: 'y' },
  };
  const next = [
    field('same', 'TEXT', { defaultValue: 'default' }),
    field('changed', 'NUMBER', { defaultValue: 3 }),
    field('new', 'BOOLEAN'),
  ];
  expect(initialValues(next, previous)).toEqual({ same: 'kept', changed: 3 });
  expect(initialValues(next, null)).toEqual({ same: 'default', changed: 3 });
});
