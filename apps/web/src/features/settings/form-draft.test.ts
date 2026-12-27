import { checkFormDefinition, FIELD_TYPES, type FormField } from '@spendflow/shared';
import { expect, test } from 'vitest';
import {
  conditionSources,
  defaultCondition,
  type DraftField,
  fromDraft,
  groupIssues,
  newField,
  toDraft,
} from './form-draft';

const base = {
  description: null,
  required: false,
  defaultValue: null,
  options: null,
  validation: null,
  visibleWhen: null,
};
const options = [
  { key: 'o_1', label: 'Uno' },
  { key: 'o_2', label: 'Dos' },
];
const published: FormField[] = [
  { ...base, key: 'f_1', type: 'TEXT', label: 'Destino', description: 'Ciudad', required: true },
  {
    ...base,
    key: 'f_2',
    type: 'MONEY',
    label: 'Coste',
    defaultValue: 1050,
    validation: { min: 5 },
  },
  { ...base, key: 'f_3', type: 'NUMBER', label: 'Días', validation: { min: 0.5, max: 30 } },
  { ...base, key: 'f_4', type: 'DATE', label: 'Ida', validation: { max: '2027-12-31' } },
  { ...base, key: 'f_5', type: 'MULTI_SELECT', label: 'Datos', options, defaultValue: ['o_1'] },
  { ...base, key: 'f_6', type: 'BOOLEAN', label: 'Hotel', defaultValue: true },
  {
    ...base,
    key: 'f_7',
    type: 'FILE',
    label: 'Factura',
    validation: { max: 2 },
    visibleWhen: { field: 'f_5', operator: 'CONTAINS', value: 'o_1' },
  },
];

const labelled = (changes: Partial<DraftField> & Pick<DraftField, 'type'>): DraftField => ({
  ...newField(changes.type),
  label: 'Campo',
  ...changes,
});
const errorsOf = (...draft: DraftField[]) => {
  const { fields } = groupIssues(checkFormDefinition(fromDraft(draft)).issues);
  return Object.fromEntries(fields);
};

test('opening and publishing without touching anything gives the same definition', () => {
  const { fields, issues } = checkFormDefinition(fromDraft(toDraft(published)));
  expect(issues).toEqual([]);
  expect(JSON.parse(JSON.stringify(fields))).toEqual(published);
});

test.each(FIELD_TYPES)('a new %s only needs its texts', (type) => {
  const field = newField(type);
  expect(errorsOf(field)[0]?.label).toBe('Escribe una etiqueta.');
  const ready = {
    ...field,
    label: 'Campo',
    options: field.options.map((option, index) => ({ ...option, label: `Opción ${index}` })),
  };
  expect(errorsOf(ready)).toEqual({});
});

test('new fields never share a key', () => {
  const keys = Array.from({ length: 50 }, () => newField('TEXT').key);
  expect(new Set(keys).size).toBe(50);
});

test('what is not a number is reported where it was written', () => {
  expect(errorsOf(labelled({ type: 'MONEY', min: 'diez' }))[0]).toEqual({
    'validation.min': 'Este límite no es válido.',
  });
  expect(errorsOf(labelled({ type: 'NUMBER', defaultValue: 'x' }))[0]).toEqual({
    defaultValue: 'El formulario no aceptaría este valor.',
  });
  expect(errorsOf(labelled({ type: 'NUMBER', min: '5', max: '1' }))[0]).toEqual({
    'validation.max': 'No puede ser menor que el mínimo.',
  });
});

test('moving a field above the one it depends on breaks the condition', () => {
  const source = labelled({ type: 'SELECT', options });
  const dependent = labelled({ type: 'TEXT', visibleWhen: defaultCondition(source) });
  expect(errorsOf(source, dependent)).toEqual({});
  expect(errorsOf(dependent, source)[0]).toEqual({
    'visibleWhen.field': 'Depende de un campo que ya no está antes que este.',
  });
});

test('only earlier lists and boxes can be a condition', () => {
  const draft = toDraft(published);
  expect(conditionSources(draft, 6).map(({ key }) => key)).toEqual(['f_5', 'f_6']);
  expect(conditionSources(draft, 4)).toEqual([]);
  for (const source of conditionSources(draft, 6)) {
    const dependent = labelled({ type: 'TEXT', visibleWhen: defaultCondition(source) });
    expect(errorsOf(source, dependent)).toEqual({});
  }
});

test('too many fields is a problem of the form', () => {
  const draft = Array.from({ length: 31 }, () => labelled({ type: 'TEXT' }));
  expect(groupIssues(checkFormDefinition(fromDraft(draft)).issues).form).toContain('30 campos');
});
