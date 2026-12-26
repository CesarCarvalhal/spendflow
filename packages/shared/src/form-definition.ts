import { z } from 'zod';
import {
  CONDITION_OPERATORS,
  FIELD_TYPES,
  type FieldType,
  type FormField,
  MAX_FILES,
  MAX_LENGTH,
  MAX_NUMBER,
  valueSchema,
} from './form-fields.js';

export const MAX_FIELDS = 30;
export const MAX_OPTIONS = 50;

export interface DefinitionIssue {
  /** Where, for example `fields.2.options.0.label`. */
  path: string;
  code: 'required' | 'invalid' | 'duplicate' | 'min' | 'max' | 'minAboveMax' | 'notEarlier';
}

/** Answers are stored under it, so it cannot be the name of something every object has. */
const key = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,39}$/)
  .refine((text) => !(text in {}));
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^\P{Cc}*$/u);
const value = z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]);
const limit = z.union([z.number(), z.string()]);

const shape = z
  .array(
    z.strictObject({
      key,
      type: z.enum(FIELD_TYPES),
      label: line(120),
      description: line(300).nullable(),
      required: z.boolean(),
      defaultValue: value.nullable(),
      options: z
        .array(z.strictObject({ key, label: line(120) }))
        .min(1)
        .max(MAX_OPTIONS)
        .nullable(),
      validation: z.strictObject({ min: limit.optional(), max: limit.optional() }).nullable(),
      visibleWhen: z
        .strictObject({ field: key, operator: z.enum(CONDITION_OPERATORS), value })
        .nullable(),
    }),
  )
  .max(MAX_FIELDS);

const hasOptions = (type: FieldType) => type === 'SELECT' || type === 'MULTI_SELECT';

const whole = (max: number, min = 0) => z.int().min(min).max(max);

/** What `min` and `max` can be. Null when the type does not have limits. */
function limitSchema({ type, options }: FormField): z.ZodType | null {
  switch (type) {
    case 'TEXT':
    case 'TEXTAREA':
      return whole(MAX_LENGTH[type]);
    case 'NUMBER':
      return z.number().min(-MAX_NUMBER).max(MAX_NUMBER);
    case 'MONEY':
      return whole(MAX_NUMBER);
    case 'DATE':
      return z.iso.date();
    case 'MULTI_SELECT':
      return whole(options?.length ?? 0);
    case 'FILE':
      return whole(MAX_FILES, 1);
    case 'SELECT':
    case 'BOOLEAN':
      return null;
  }
}

/** A question can only depend on answers that come from a closed list. */
export const canBeCondition = ({ type }: Pick<FormField, 'type'>): boolean =>
  hasOptions(type) || type === 'BOOLEAN';

function checkCondition(
  { visibleWhen }: FormField,
  earlier: readonly FormField[],
): DefinitionIssue[] {
  if (!visibleWhen) return [];
  const { operator, value } = visibleWhen;
  const source = earlier.find((field) => field.key === visibleWhen.field);
  if (!source) return [{ path: 'visibleWhen.field', code: 'notEarlier' }];
  if (!canBeCondition(source)) return [{ path: 'visibleWhen.field', code: 'invalid' }];
  if (operator === 'CONTAINS' && source.type !== 'MULTI_SELECT') {
    return [{ path: 'visibleWhen.operator', code: 'invalid' }];
  }
  const expected = valueSchema({
    ...source,
    type: operator === 'CONTAINS' ? 'SELECT' : source.type,
    validation: null,
  });
  return expected.safeParse(value).success ? [] : [{ path: 'visibleWhen.value', code: 'invalid' }];
}

function checkLimits(field: FormField): DefinitionIssue[] {
  const { validation, type } = field;
  if (!validation) return [];
  const schema = limitSchema(field);
  const issues = (['min', 'max'] as const).flatMap((side): DefinitionIssue[] => {
    const limit = validation[side];
    if (limit === undefined) return [];
    const isAllowed = schema !== null && !(type === 'FILE' && side === 'min');
    return isAllowed && schema.safeParse(limit).success
      ? []
      : [{ path: `validation.${side}`, code: 'invalid' }];
  });
  const { min, max } = validation;
  if (issues.length === 0 && min !== undefined && max !== undefined && min > max) {
    return [{ path: 'validation.max', code: 'minAboveMax' }];
  }
  return issues;
}

function duplicates(items: readonly string[], path: (index: number) => string): DefinitionIssue[] {
  return items.flatMap((item, index) =>
    items.indexOf(item) < index ? [{ path: path(index), code: 'duplicate' }] : [],
  );
}

function checkField(field: FormField, earlier: readonly FormField[]): DefinitionIssue[] {
  const { type, options, defaultValue } = field;
  const issues = [...checkLimits(field), ...checkCondition(field, earlier)];
  if (hasOptions(type) !== (options !== null)) {
    issues.push({ path: 'options', code: options ? 'invalid' : 'required' });
  }
  issues.push(
    ...duplicates(
      (options ?? []).map((option) => option.key),
      (index) => `options.${index}.key`,
    ),
    ...duplicates(
      (options ?? []).map(({ label }) => label.toLowerCase()),
      (index) => `options.${index}.label`,
    ),
  );
  // The default must be an answer the form would accept.
  if (
    issues.length === 0 &&
    defaultValue !== null &&
    !valueSchema(field).safeParse(defaultValue).success
  ) {
    issues.push({ path: 'defaultValue', code: 'invalid' });
  }
  return issues;
}

function shapeCode(issue: z.core.$ZodIssue): DefinitionIssue['code'] {
  if (issue.code === 'too_big') return 'max';
  if (issue.code !== 'too_small') return 'invalid';
  return issue.origin === 'string' ? 'required' : 'min';
}

/**
 * Validates the definition of a form before publishing it; the editor and the API share it.
 * The fields come back clean, or empty when their shape is not even valid.
 */
export function checkFormDefinition(input: unknown): {
  fields: FormField[];
  issues: DefinitionIssue[];
} {
  const result = shape.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => ({
      path: ['fields', ...issue.path].join('.'),
      code: shapeCode(issue),
    }));
    return { fields: [], issues };
  }
  const fields = result.data.map((field) => ({
    ...field,
    validation:
      field.validation?.min === undefined && field.validation?.max === undefined
        ? null
        : field.validation,
  }));
  const issues = [
    ...duplicates(
      fields.map((field) => field.key),
      (index) => `fields.${index}.key`,
    ),
    ...fields.flatMap((field, index) =>
      checkField(field, fields.slice(0, index)).map(({ path, code }) => ({
        path: `fields.${index}.${path}`,
        code,
      })),
    ),
  ];
  return { fields, issues };
}
