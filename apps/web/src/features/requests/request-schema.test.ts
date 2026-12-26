import { expect, test } from 'vitest';
import { type RequestFormValues, requestSchema, toFormValues } from './request-schema';

const valid: RequestFormValues = {
  title: 'Portátil',
  description: '',
  supplier: 'TecnoSuministros',
  categoryId: 'hardware',
  teamId: 'engineering',
  amount: '1.400,00',
  spendDate: '2020-01-15',
  purchaseId: '',
  attachments: [],
};

const errorsOf = (
  values: Partial<RequestFormValues>,
  type: 'PURCHASE' | 'EXPENSE' = 'PURCHASE',
  submit = true,
) =>
  requestSchema(type, submit)
    .safeParse({ ...valid, ...values })
    .error?.issues.map(({ path }) => path[0]) ?? [];

test('turns the form into API values', () => {
  expect(requestSchema('PURCHASE', true).parse(valid)).toMatchObject({
    amount: 140_000,
    description: null,
    purchaseId: null,
  });
});

test('sending needs every main field; a draft only the basics', () => {
  const empty = toFormValues(null, '');
  expect(errorsOf(empty, 'PURCHASE', false)).toEqual(['title', 'categoryId', 'teamId']);
  expect(errorsOf({ amount: '', supplier: '', spendDate: '' })).toEqual([
    'amount',
    'supplier',
    'spendDate',
  ]);
  expect(errorsOf({ amount: '', supplier: '', spendDate: '' }, 'PURCHASE', false)).toEqual([]);
});

test.each(['0', '-3', 'mil'])('rejects %s as an amount, also in a draft', (amount) => {
  expect(errorsOf({ amount }, 'PURCHASE', false)).toEqual(['amount']);
});

test('only an expense must be in the past', () => {
  expect(errorsOf({ spendDate: '2999-01-01' }, 'EXPENSE')).toEqual(['spendDate']);
  expect(errorsOf({ spendDate: '2999-01-01' }, 'PURCHASE')).toEqual([]);
});

test('limits file types and size', () => {
  expect(errorsOf({ attachments: [{ fileName: 'factura.PDF', sizeBytes: 1000 }] })).toEqual([]);
  expect(errorsOf({ attachments: [{ fileName: 'virus.exe', sizeBytes: 1000 }] })).toEqual([
    'attachments',
  ]);
  expect(
    errorsOf({ attachments: [{ fileName: 'foto.png', sizeBytes: 11 * 1024 * 1024 }] }),
  ).toEqual(['attachments']);
});
