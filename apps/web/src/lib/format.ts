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
const monthName = new Intl.DateTimeFormat(LOCALE, { month: 'short' });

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
export const formatMonth = (date: string): string => monthName.format(parseDate(date));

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

export const toMoneyInput = (minor: number | null): string =>
  minor === null ? '' : (minor / 100).toFixed(2).replace('.', ',');
