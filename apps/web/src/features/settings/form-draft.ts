import {
  canBeCondition,
  type DefinitionIssue,
  type FieldType,
  type FormField,
  MAX_FIELDS,
  MAX_OPTIONS,
} from '@spendflow/shared';
import { type FieldInput, fromInputs, toInputs } from '@/lib/field-values';
import { parseMoney, parseNumber, toMoneyInput } from '@/lib/format';

/** A field while it is being edited: what the controls hold, even if it is not valid yet. */
export interface DraftField extends Pick<
  FormField,
  'key' | 'type' | 'label' | 'required' | 'visibleWhen'
> {
  /** For the sortable list. The same as the key. */
  id: string;
  description: string;
  options: { key: string; label: string }[];
  defaultValue: FieldInput;
  min: string;
  max: string;
}

export const hasOptions = (type: FieldType) => type === 'SELECT' || type === 'MULTI_SELECT';

/** Stable and unrelated to the label, which can change. */
const newKey = (prefix: 'f' | 'o') => `${prefix}_${crypto.randomUUID().slice(0, 8)}`;

export const newOption = (label = '') => ({ key: newKey('o'), label });

export function newField(type: FieldType): DraftField {
  const key = newKey('f');
  return {
    id: key,
    key,
    type,
    label: '',
    description: '',
    required: false,
    options: hasOptions(type) ? [newOption(), newOption()] : [],
    defaultValue: type === 'BOOLEAN' ? false : type === 'MULTI_SELECT' ? [] : '',
    min: '',
    max: '',
    visibleWhen: null,
  };
}

const toLimitInput = (type: FieldType, limit: number | string | undefined): string => {
  if (typeof limit !== 'number') return limit ?? '';
  return type === 'MONEY' ? toMoneyInput(limit) : String(limit).replace('.', ',');
};

/** What is not a number becomes NaN, so the validator reports it. */
function fromLimitInput(type: FieldType, text: string): number | string | undefined {
  if (!text.trim()) return undefined;
  if (type === 'DATE') return text;
  return type === 'MONEY' ? (parseMoney(text) ?? Number.NaN) : parseNumber(text);
}

export const toDraft = (fields: FormField[]): DraftField[] =>
  fields.map((field) => ({
    id: field.key,
    key: field.key,
    type: field.type,
    label: field.label,
    required: field.required,
    visibleWhen: field.visibleWhen,
    description: field.description ?? '',
    options: field.options ?? [],
    defaultValue: toInputs([field], { [field.key]: field.defaultValue })[field.key] ?? '',
    min: toLimitInput(field.type, field.validation?.min),
    max: toLimitInput(field.type, field.validation?.max),
  }));

const isEmpty = (value: unknown) =>
  value === undefined ||
  value === false ||
  (typeof value === 'string' && !value.trim()) ||
  (Array.isArray(value) && value.length === 0);

/** The definition that is previewed, checked and published. */
export const fromDraft = (draft: DraftField[]): FormField[] =>
  draft.map(
    ({ key, type, label, required, visibleWhen, description, options, defaultValue, min, max }) => {
      const field: FormField = {
        key,
        type,
        label,
        description: description.trim() || null,
        required,
        defaultValue: null,
        options: hasOptions(type) ? options : null,
        validation:
          min.trim() || max.trim()
            ? { min: fromLimitInput(type, min), max: fromLimitInput(type, max) }
            : null,
        visibleWhen,
      };
      const value = fromInputs([field], { [key]: defaultValue })[key];
      return { ...field, defaultValue: isEmpty(value) ? null : (value ?? null) };
    },
  );

/** Fields whose answer can decide whether the one at `index` is shown. */
export const conditionSources = (draft: DraftField[], index: number): DraftField[] =>
  draft.slice(0, index).filter(canBeCondition);

/** Where to start from when a field is chosen as the condition. */
export function defaultCondition({
  key,
  type,
  options,
}: DraftField): NonNullable<FormField['visibleWhen']> {
  if (type === 'BOOLEAN') return { field: key, operator: 'EQUALS', value: true };
  return {
    field: key,
    operator: type === 'MULTI_SELECT' ? 'CONTAINS' : 'EQUALS',
    value: options[0]?.key ?? '',
  };
}

function issueText(path: string, code: DefinitionIssue['code']): string {
  if (code === 'minAboveMax') return 'No puede ser menor que el mínimo.';
  if (code === 'notEarlier') return 'Depende de un campo que ya no está antes que este.';
  if (path === 'label')
    return code === 'required' ? 'Escribe una etiqueta.' : 'Es demasiado larga.';
  if (path === 'description') return 'Es demasiado larga.';
  if (path === 'options') {
    return code === 'max'
      ? `Usa como máximo ${MAX_OPTIONS} opciones.`
      : 'Añade al menos una opción.';
  }
  if (path.startsWith('options.')) {
    if (code === 'required') return 'Escribe la opción o quítala.';
    return code === 'duplicate' ? 'Esta opción está repetida.' : 'Es demasiado larga.';
  }
  if (path === 'defaultValue') return 'El formulario no aceptaría este valor.';
  if (path.startsWith('validation.')) return 'Este límite no es válido.';
  if (path.startsWith('visibleWhen')) return 'Elige otra condición.';
  return 'Revisa este dato.';
}

/** Messages by field index and path inside it. Those of the whole form go in `form`. */
export function groupIssues(issues: DefinitionIssue[]) {
  const fields = new Map<number, Record<string, string>>();
  let form: string | null = null;
  for (const { path, code } of issues) {
    const [, index, ...rest] = path.split('.');
    if (index === undefined) {
      form = code === 'max' ? `Usa como máximo ${MAX_FIELDS} campos.` : 'Revisa el formulario.';
      continue;
    }
    const errors = fields.get(Number(index)) ?? {};
    const inner = rest.join('.');
    errors[inner] ??= issueText(inner, code);
    fields.set(Number(index), errors);
  }
  return { form, fields };
}
