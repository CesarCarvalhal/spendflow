import { expect, test } from 'vitest';
import { formatDate, formatFileSize, formatMoney, parseMoney, toMoneyInput } from './format';

test.each([
  ['1.234,56', 123_456],
  ['1234,5', 123_450],
  ['1234.56', 123_456],
  ['1.400', 140_000],
  ['1.234.567', 123_456_700],
  ['38,50 €', 3850],
  ['0,29', 29],
])('reads %s as cents', (text, cents) => {
  expect(parseMoney(text)).toBe(cents);
});

test.each(['', 'abc', '-5', '1,234', '12,345.6', '1.2.3'])('rejects %j as an amount', (text) => {
  expect(parseMoney(text)).toBeNull();
});

test('an amount survives editing', () => {
  expect(parseMoney(toMoneyInput(123_456))).toBe(123_456);
});

test('formats for Spanish readers', () => {
  expect(formatMoney(140_000).replace(/\s/g, ' ')).toBe('1.400,00 €');
  expect(formatMoney(null)).toBe('—');
  expect(formatFileSize(184_320)).toBe('180 KB');
});

test('a business date never moves to the previous day', () => {
  expect(formatDate('2027-01-15')).toMatch(/^15 ene/);
});
