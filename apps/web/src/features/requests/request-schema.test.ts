import type { FormField } from '@spendflow/shared';
import { expect, test } from 'vitest';
import {
  checkRequest,
  countFiles,
  type RequestFormContext,
  type RequestFormValues,
  requestResolver,
  toFormValues,
} from './request-schema';

const valid: RequestFormValues = {
  title: 'Portátil',
  description: '',
  supplier: 'TecnoSuministros',
  categoryId: 'hardware',
  teamId: 'engineering',
  amount: '1.400,00',
  spendDate: '2020-01-15',
  purchaseId: '',
  customValues: {},
};
const purchase: RequestFormContext = { type: 'PURCHASE', fields: [], fileCounts: {} };
const field = (key: string, extra: Partial<FormField>): FormField => ({
  key,
  type: 'TEXT',
  label: key,
  description: null,
  required: true,
  defaultValue: null,
  options: null,
  validation: null,
  visibleWhen: null,
  ...extra,
});
const trip: RequestFormContext = {
  type: 'EXPENSE',
  fields: [
    field('stay', { type: 'BOOLEAN', required: false }),
    field('nights', {
      type: 'NUMBER',
      visibleWhen: { field: 'stay', operator: 'EQUALS', value: true },
    }),
    field('receipt', { type: 'FILE' }),
  ],
  fileCounts: {},
};

const errorsOf = (
  values: Partial<RequestFormValues>,
  context: RequestFormContext = purchase,
  requireAll = true,
) => Object.keys(checkRequest({ ...valid, ...values }, context, requireAll).errors);

test('turns the form into what the API expects', () => {
  expect(checkRequest(valid, purchase, true)).toEqual({
    errors: {},
    input: {
      type: 'PURCHASE',
      title: 'Portátil',
      description: null,
      supplier: 'TecnoSuministros',
      categoryId: 'hardware',
      teamId: 'engineering',
      amountMinor: 140_000,
      spendDate: '2020-01-15',
      purchaseId: null,
    },
  });
});

test('sending needs every main field; a draft only the basics', () => {
  expect(errorsOf(toFormValues(null, ''), purchase, false)).toEqual([
    'title',
    'categoryId',
    'teamId',
  ]);
  const incomplete = { amount: '', supplier: '', spendDate: '' };
  expect(errorsOf(incomplete)).toEqual(['amount', 'supplier', 'spendDate']);
  expect(errorsOf(incomplete, purchase, false)).toEqual([]);
});

test.each(['0', '-3', 'mil'])('rejects %s as an amount, also in a draft', (amount) => {
  expect(errorsOf({ amount }, purchase, false)).toEqual(['amount']);
});

test('only an expense must be in the past', () => {
  const future = { spendDate: '2999-01-01' };
  expect(errorsOf(future, { ...purchase, type: 'EXPENSE' })).toEqual(['spendDate']);
  expect(errorsOf(future)).toEqual([]);
});

test('custom fields follow their conditions and count their files', () => {
  expect(errorsOf({ customValues: { stay: true } }, trip)).toEqual([
    'customValues.nights',
    'customValues.receipt',
  ]);
  const withFile = { ...trip, fileCounts: countFiles([{ fieldKey: 'receipt' }] as never) };
  const { errors, input } = checkRequest(
    { ...valid, customValues: { stay: false, nights: '3' } },
    withFile,
    true,
  );
  expect(errors).toEqual({});
  expect(input?.customValues).toEqual({ stay: false });
  expect(errorsOf({ customValues: { stay: true } }, trip, false)).toEqual([]);
});

test('the form receives each error next to its field', async () => {
  const values = { ...valid, title: '', customValues: { stay: true } };
  const { errors } = await requestResolver(values, trip, {
    fields: {},
    shouldUseNativeValidation: false,
  });
  expect(errors).toMatchObject({
    title: { message: 'Escribe un título.' },
    customValues: { nights: { message: 'Rellena este dato.' } },
  });
});
