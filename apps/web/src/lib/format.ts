const LOCALE = 'es-ES';

const money = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'EUR',
  useGrouping: 'always',
});
const wholeMoney = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
  useGrouping: 'always',
});
const shortDate = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const dateTime = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/** `null` is a draft without an amount yet. */
export const formatMoney = (minor: number | null): string =>
  minor === null ? '—' : money.format(minor / 100);
/** For totals, where cents are noise. */
export const formatWholeMoney = (minor: number): string => wholeMoney.format(minor / 100);

/** Business dates have no time zone: parse them as local, never as UTC. */
const parseDate = (date: string): Date => new Date(date.length === 10 ? `${date}T00:00:00` : date);

export const formatDate = (date: string | null): string =>
  date ? shortDate.format(parseDate(date)) : '—';
export const formatDateTime = (date: string): string => dateTime.format(parseDate(date));

const longMonth = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' });
const shortMonth = new Intl.DateTimeFormat(LOCALE, { month: 'short' });
const compactMoney = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'EUR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** Months are `2027-01`. */
export const formatMonth = (month: string): string => longMonth.format(parseDate(`${month}-01`));
export const formatShortMonth = (month: string): string =>
  shortMonth.format(parseDate(`${month}-01`));
/** For the axis of a chart. */
export const formatCompactMoney = (minor: number): string => compactMoney.format(minor / 100);

/** Today where the person is, as a business date. */
export function today(): string {
  const now = new Date();
  const twoDigits = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${twoDigits(now.getMonth() + 1)}-${twoDigits(now.getDate())}`;
}

export const formatRequestNumber = (number: number): string => `SF-${number}`;

export const formatFileSize = (bytes: number): string =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} MB`;

/** Accepts "1.234,56", "1234,56" and "1234.56"; returns cents, or null when it is not an amount. */
export function parseMoney(text: string): number | null {
  const compact = text.replace(/[\s€]/g, '');
  const normalized = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$|^\d+,\d{1,2}$/.test(compact)
    ? compact.replaceAll('.', '').replace(',', '.')
    : compact;
  return /^\d+(\.\d{1,2})?$/.test(normalized) ? Math.round(Number(normalized) * 100) : null;
}

/** The same notation for any number: "1.000" is a thousand. */
export function parseNumber(text: string): number {
  const compact = text.replace(/\s/g, '');
  const hasGroups = /^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(compact);
  const normalized = (hasGroups ? compact.replaceAll('.', '') : compact).replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : Number.NaN;
}

export const formatNumber = (value: number): string =>
  value.toLocaleString(LOCALE, { maximumFractionDigits: 20, useGrouping: 'always' });

export const toMoneyInput = (minor: number | null): string =>
  minor === null ? '' : (minor / 100).toFixed(2).replace('.', ',');
