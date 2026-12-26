import { checkCustomValues, type FormField } from '@spendflow/shared';
import type { FieldErrors, Resolver } from 'react-hook-form';
import { z } from 'zod';
import type { ApiError } from '@/lib/api/client';
import type { RequestDetail, RequestInput, RequestType } from '@/lib/api/types';
import { parseMoney, toMoneyInput } from '@/lib/format';
import { type FieldInput, fromInputs, issueMessage, toInputs } from '@/lib/field-values';

const today = () => new Date().toLocaleDateString('sv-SE');
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Usa como máximo ${max} caracteres.`)
    .transform((text) => text || null);

const draftSchema = z.object({
  title: z.string().trim().min(1, 'Escribe un título.').max(120, 'Usa como máximo 120 caracteres.'),
  description: optionalText(2000),
  supplier: optionalText(120),
  categoryId: z.string().min(1, 'Elige una categoría.'),
  teamId: z.string().min(1, 'Elige un equipo.'),
  amount: z.string().transform((text, context) => {
    if (!text.trim()) return null;
    const minor = parseMoney(text);
    if (minor === null || minor <= 0) {
      context.addIssue({
        code: 'custom',
        message: 'Escribe un importe mayor que cero, por ejemplo 120,50.',
      });
      return z.NEVER;
    }
    return minor;
  }),
  spendDate: z.string().transform((date) => date || null),
  purchaseId: z.string().transform((id) => id || null),
});

export type RequestFormValues = z.input<typeof draftSchema> & {
  customValues: Record<string, FieldInput>;
};

export interface RequestFormContext {
  type: RequestType;
  /** Of the form that the saved draft uses. Empty until there is one. */
  fields: FormField[];
  fileCounts: Record<string, number>;
}

/** Messages by path, such as `amount` or `customValues.f_dest`. */
export type RequestErrors = Record<string, string>;

/** Quick help while typing. The API validates again and has the last word. */
export function checkRequest(
  { customValues, ...main }: RequestFormValues,
  { type, fields, fileCounts }: RequestFormContext,
  requireAll: boolean,
): { errors: RequestErrors; input: RequestInput | null } {
  const errors: RequestErrors = {};
  const result = draftSchema.safeParse(main);
  for (const { path, message } of result.error?.issues ?? []) errors[String(path[0])] ??= message;
  if (requireAll) {
    if (!main.amount.trim()) errors.amount = 'Escribe el importe.';
    if (!main.supplier.trim()) errors.supplier = 'Escribe el proveedor.';
    if (!main.spendDate) errors.spendDate = 'Elige la fecha.';
    else if (type === 'EXPENSE' && main.spendDate > today()) {
      errors.spendDate = 'La fecha de un gasto no puede ser futura.';
    }
  }

  const answers = checkCustomValues(fields, fromInputs(fields, customValues), {
    requireAll,
    fileCounts,
  });
  for (const { key, code } of answers.issues) {
    const field = fields.find((item) => item.key === key);
    if (field) errors[`customValues.${key}`] = issueMessage(field, code);
  }

  if (!result.success || Object.keys(errors).length > 0) return { errors, input: null };
  const { amount, ...values } = result.data;
  const input = { ...values, type, amountMinor: amount };
  return { errors, input: fields.length > 0 ? { ...input, customValues: answers.values } : input };
}

export const requestResolver: Resolver<RequestFormValues, RequestFormContext> = (
  values,
  context,
) => {
  const { errors } = checkRequest(values, context!, true);
  if (Object.keys(errors).length === 0) return { values, errors: {} };
  const nested: Record<string, unknown> = {};
  const custom: Record<string, unknown> = {};
  for (const [path, message] of Object.entries(errors)) {
    const [name, key] = path.split('.');
    if (key) custom[key] = { type: 'custom', message };
    else if (name) nested[name] = { type: 'custom', message };
  }
  if (Object.keys(custom).length > 0) nested.customValues = custom;
  return { values: {}, errors: nested as FieldErrors<RequestFormValues> };
};

const SERVER_MESSAGES: Record<string, string> = {
  teamId: 'Ya no puedes usar este equipo. Elige otro.',
  categoryId: 'Esta categoría ya no está disponible. Elige otra.',
  purchaseId: 'Esta compra ya no está disponible. Elige otra o quita el vínculo.',
  spendDate: 'La fecha de un gasto no puede ser futura.',
};

/** For what only the server knows, or changed since the screen was loaded. */
export const serverErrors = ({ fields }: ApiError): RequestErrors =>
  Object.fromEntries(
    fields.map(({ path }) => [
      path === 'amountMinor' ? 'amount' : path,
      SERVER_MESSAGES[path] ?? 'Revisa este dato.',
    ]),
  );

export const toFormValues = (
  request: RequestDetail | null,
  defaultTeamId: string,
): RequestFormValues => ({
  title: request?.title ?? '',
  description: request?.description ?? '',
  supplier: request?.supplier ?? '',
  categoryId: request?.category.id ?? '',
  teamId: request?.team.id ?? defaultTeamId,
  amount: toMoneyInput(request?.amountMinor ?? null),
  spendDate: request?.spendDate ?? '',
  purchaseId: request?.purchase?.id ?? '',
  customValues: request ? toInputs(request.formVersion.fields, request.customValues) : {},
});

export function countFiles(attachments: RequestDetail['attachments']): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { fieldKey } of attachments) {
    if (fieldKey) counts[fieldKey] = (counts[fieldKey] ?? 0) + 1;
  }
  return counts;
}
