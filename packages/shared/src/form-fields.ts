import { z } from 'zod';

export const FIELD_TYPES = [
  'TEXT',
  'TEXTAREA',
  'NUMBER',
  'MONEY',
  'DATE',
  'SELECT',
  'MULTI_SELECT',
  'BOOLEAN',
  'FILE',
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const CONDITION_OPERATORS = ['EQUALS', 'NOT_EQUALS', 'CONTAINS'] as const;
export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

export type FieldValue = string | number | boolean | string[];
export type CustomValues = Record<string, FieldValue>;

/** One custom field of a published form version. Described in docs/DATABASE.md. */
export interface FormField {
  /** Never changes, even when the label does. */
  key: string;
  type: FieldType;
  label: string;
  description: string | null;
  required: boolean;
  defaultValue: FieldValue | null;
  options: { key: string; label: string }[] | null;
  /** Length, value, date, number of options or number of files, depending on the type. */
  validation: { min?: number | string; max?: number | string } | null;
  visibleWhen: { field: string; operator: ConditionOperator; value: FieldValue } | null;
}

export interface CustomValueIssue {
  key: string;
  code: 'required' | 'invalid' | 'min' | 'max' | 'unknown';
}

export const MAX_LENGTH = { TEXT: 500, TEXTAREA: 5000 };
export const MAX_NUMBER = 1e13;
export const MAX_FILES = 10;

const isMissing = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === 'string' && value.trim() === '') ||
  (Array.isArray(value) && value.length === 0);

function matches(condition: NonNullable<FormField['visibleWhen']>, value: unknown): boolean {
  const expected = condition.value;
  if (condition.operator === 'CONTAINS') return Array.isArray(value) && value.includes(expected);
  // A box nobody ticked is a "no".
  const actual = typeof expected === 'boolean' ? value === true : value;
  const isEqual = Array.isArray(expected)
    ? Array.isArray(actual) &&
      actual.length === expected.length &&
      expected.every((item) => actual.includes(item))
    : actual === expected;
  return condition.operator === 'EQUALS' ? isEqual : !isEqual;
}

/** The fields to show. One that depends on a hidden field sees it as empty. */
export function visibleFields(
  fields: readonly FormField[],
  values: Readonly<Record<string, unknown>>,
): FormField[] {
  const visible = new Set<string>();
  return fields.filter(({ key, visibleWhen }) => {
    const isVisible =
      !visibleWhen ||
      matches(visibleWhen, visible.has(visibleWhen.field) ? values[visibleWhen.field] : undefined);
    if (isVisible) visible.add(key);
    return isVisible;
  });
}

/** The value of a field that has one. Whether it can be missing is decided apart. */
export function valueSchema({ type, options, validation }: FormField): z.ZodType<FieldValue> {
  const min = validation?.min;
  const max = validation?.max;
  const minNumber = typeof min === 'number' ? min : undefined;
  const maxNumber = typeof max === 'number' ? max : undefined;
  const option = z.enum((options ?? []).map(({ key }) => key));
  switch (type) {
    case 'TEXT':
    case 'TEXTAREA':
      return (
        z
          .string()
          .trim()
          // PostgreSQL cannot store this character.
          .refine((text) => !text.includes('\u0000'))
          .min(minNumber ?? 0)
          .max(maxNumber ?? MAX_LENGTH[type])
      );
    case 'NUMBER':
      return z
        .number()
        .min(minNumber ?? -MAX_NUMBER)
        .max(maxNumber ?? MAX_NUMBER);
    case 'MONEY':
      return z
        .int()
        .min(minNumber ?? 0)
        .max(maxNumber ?? MAX_NUMBER);
    case 'DATE':
      // ISO dates sort like text.
      return z.iso.date().superRefine((date, context) => {
        const issue = { origin: 'date', input: date } as const;
        if (typeof min === 'string' && date < min) {
          context.addIssue({ ...issue, code: 'too_small', minimum: Date.parse(min) });
        }
        if (typeof max === 'string' && date > max) {
          context.addIssue({ ...issue, code: 'too_big', maximum: Date.parse(max) });
        }
      });
    case 'SELECT':
      return option;
    case 'MULTI_SELECT':
      return z
        .array(option)
        .refine((keys) => new Set(keys).size === keys.length)
        .min(minNumber ?? 0)
        .max(maxNumber ?? options?.length ?? 0);
    case 'BOOLEAN':
      return z.boolean();
    case 'FILE':
      return z.never();
  }
}

const ISSUE_CODES: Partial<Record<string, CustomValueIssue['code']>> = {
  too_small: 'min',
  too_big: 'max',
};

/**
 * Validates the answers to a form; the API and the web share it, so they never disagree.
 * Answers to hidden fields are dropped. A draft can leave required fields empty.
 */
export function checkCustomValues(
  fields: readonly FormField[],
  input: Readonly<Record<string, unknown>>,
  {
    requireAll,
    fileCounts = {},
  }: { requireAll: boolean; fileCounts?: Readonly<Record<string, number>> },
): { values: CustomValues; issues: CustomValueIssue[] } {
  const known = new Set(fields.filter(({ type }) => type !== 'FILE').map(({ key }) => key));
  const issues: CustomValueIssue[] = Object.keys(input)
    .filter((key) => !known.has(key))
    .map((key) => ({ key, code: 'unknown' }));
  const values: [string, FieldValue][] = [];

  for (const field of visibleFields(fields, input)) {
    const { key, type, required } = field;
    if (type === 'FILE') {
      const count = fileCounts[key] ?? 0;
      if (count > maxFilesOf(field)) issues.push({ key, code: 'max' });
      else if (count === 0 && required && requireAll) issues.push({ key, code: 'required' });
      continue;
    }
    const value = input[key];
    if (isMissing(value) || (type === 'BOOLEAN' && value === false)) {
      if (required && requireAll) issues.push({ key, code: 'required' });
      else if (value === false) values.push([key, false]);
      continue;
    }
    const result = valueSchema(field).safeParse(value);
    if (result.success) values.push([key, result.data]);
    else issues.push({ key, code: ISSUE_CODES[result.error.issues[0]?.code ?? ''] ?? 'invalid' });
  }
  // Not a plain object literal assignment: a key such as "__proto__" stays a normal property.
  return { values: Object.fromEntries(values), issues };
}

export function maxFilesOf({ validation }: Pick<FormField, 'validation'>): number {
  return typeof validation?.max === 'number' ? Math.min(validation.max, MAX_FILES) : MAX_FILES;
}

/** Answers for a new form: the ones whose field also exists there, and the defaults. */
export function initialValues(
  fields: readonly FormField[],
  previous: { fields: readonly FormField[]; values: Readonly<Record<string, unknown>> } | null,
): CustomValues {
  const entries = fields.flatMap(({ key, type, defaultValue }): [string, FieldValue][] => {
    if (type === 'FILE') return [];
    const isKept = previous?.fields.some((field) => field.key === key && field.type === type);
    const value = isKept ? (previous?.values[key] as FieldValue | undefined) : defaultValue;
    return value === undefined || value === null ? [] : [[key, value]];
  });
  return Object.fromEntries(entries);
}
