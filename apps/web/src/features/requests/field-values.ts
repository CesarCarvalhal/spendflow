import {
  type CustomValueIssue,
  type CustomValues,
  type FieldValue,
  type FormField,
  visibleFields,
} from '@spendflow/shared';
import {
  formatDate,
  formatMoney,
  formatNumber,
  parseMoney,
  parseNumber,
  toMoneyInput,
} from '@/lib/format';

/** What a control holds while the person types. */
export type FieldInput = string | boolean | string[];

function toInput({ type }: FormField, value: unknown): FieldInput {
  if (type === 'BOOLEAN') return value === true;
  if (type === 'MULTI_SELECT') return Array.isArray(value) ? (value as string[]) : [];
  if (typeof value === 'number') {
    return type === 'MONEY' ? toMoneyInput(value) : String(value).replace('.', ',');
  }
  return typeof value === 'string' ? value : '';
}

export const toInputs = (
  fields: FormField[],
  values: Record<string, unknown>,
): Record<string, FieldInput> =>
  Object.fromEntries(fields.map((field) => [field.key, toInput(field, values[field.key])]));

/** Something that is not a number becomes NaN, so the validator reports it. */
function fromInput({ type }: FormField, input: FieldInput | undefined): FieldValue | undefined {
  if (typeof input !== 'string' || (type !== 'NUMBER' && type !== 'MONEY')) return input;
  if (!input.trim()) return undefined;
  return type === 'MONEY' ? (parseMoney(input) ?? Number.NaN) : parseNumber(input);
}

export const fromInputs = (
  fields: FormField[],
  inputs: Record<string, FieldInput>,
): Record<string, FieldValue | undefined> =>
  Object.fromEntries(
    fields
      .filter(({ type }) => type !== 'FILE')
      .map((field) => [field.key, fromInput(field, inputs[field.key])]),
  );

const LIMIT_MESSAGES: Record<FormField['type'], (limit: string) => { min: string; max: string }> = {
  TEXT: textLimit,
  TEXTAREA: textLimit,
  NUMBER: valueLimit,
  MONEY: valueLimit,
  DATE: (limit) => ({
    min: `Elige una fecha desde el ${limit}.`,
    max: `Elige una fecha hasta el ${limit}.`,
  }),
  SELECT: optionLimit,
  MULTI_SELECT: optionLimit,
  BOOLEAN: valueLimit,
  FILE: (limit) => ({
    min: `Adjunta al menos ${limit}.`,
    max: `Adjunta como máximo ${limit} ${limit === '1' ? 'archivo' : 'archivos'}.`,
  }),
};

function textLimit(limit: string) {
  return {
    min: `Usa al menos ${limit} caracteres.`,
    max: `Usa como máximo ${limit} caracteres.`,
  };
}
function valueLimit(limit: string) {
  return { min: `El mínimo es ${limit}.`, max: `El máximo es ${limit}.` };
}
function optionLimit(limit: string) {
  return { min: `Elige al menos ${limit}.`, max: `Elige como máximo ${limit}.` };
}

function formatLimit(type: FormField['type'], limit: number | string): string {
  if (typeof limit === 'string') return formatDate(limit);
  return type === 'MONEY' ? formatMoney(limit) : formatNumber(limit);
}

export function issueMessage(field: FormField, code: CustomValueIssue['code']): string {
  const { type, validation } = field;
  if (code === 'required') {
    if (type === 'BOOLEAN') return 'Marca esta casilla para continuar.';
    if (type === 'FILE') return 'Adjunta al menos un archivo.';
    if (type === 'SELECT' || type === 'MULTI_SELECT') return 'Elige una opción.';
    return 'Rellena este dato.';
  }
  if (code === 'min' || code === 'max') {
    const limit = validation?.[code];
    // Without a limit of its own, it hit the general one.
    if (limit === undefined)
      return code === 'min' ? 'Es demasiado pequeño.' : 'Es demasiado grande.';
    return LIMIT_MESSAGES[type](formatLimit(type, limit))[code];
  }
  if (type === 'NUMBER') return 'Escribe un número.';
  if (type === 'MONEY') return 'Escribe un importe, por ejemplo 120,50.';
  return 'Revisa este dato.';
}

function formatValue({ type, options }: FormField, value: FieldValue): string {
  const label = (key: string) => options?.find((option) => option.key === key)?.label ?? key;
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (typeof value === 'number') return type === 'MONEY' ? formatMoney(value) : formatNumber(value);
  if (Array.isArray(value)) return value.map(label).join(', ');
  if (type === 'SELECT') return label(value);
  return type === 'DATE' ? formatDate(value) : value;
}

/** What was answered, in the order of the form. */
export const answeredFields = (fields: FormField[], values: CustomValues) =>
  visibleFields(fields, values).flatMap((field) => {
    const value = values[field.key];
    return value === undefined
      ? []
      : [{ key: field.key, label: field.label, text: formatValue(field, value) }];
  });
