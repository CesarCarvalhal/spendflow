import { z } from 'zod';
import type { RequestDetail, RequestInput, RequestType } from '@/lib/api/types';
import { parseMoney, toMoneyInput } from '@/lib/format';

const MAX_FILES = 10;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const FILE_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'webp'];

const today = () => new Date().toLocaleDateString('sv-SE');
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Usa como máximo ${max} caracteres.`)
    .transform((text) => text || null);

/** Quick help while typing. The API validates again and has the last word. */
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
  attachments: z
    .array(
      z.object({
        fileName: z
          .string()
          .refine(
            (name) => FILE_EXTENSIONS.includes(name.split('.').at(-1)?.toLowerCase() ?? ''),
            'Solo se admiten PDF, JPG, PNG y WebP.',
          ),
        sizeBytes: z.number().max(MAX_FILE_BYTES, 'Cada archivo puede ocupar hasta 10 MB.'),
      }),
    )
    .max(MAX_FILES, `Adjunta como máximo ${MAX_FILES} archivos.`),
});

export type RequestFormValues = z.input<typeof draftSchema>;
export type RequestFormResult = z.output<typeof draftSchema>;

export function requestSchema(type: RequestType, submit: boolean) {
  if (!submit) return draftSchema;
  return draftSchema.superRefine((values, context) => {
    const require = (path: keyof RequestFormValues, message: string) =>
      context.addIssue({ code: 'custom', path: [path], message });
    if (values.amount === null) require('amount', 'Escribe el importe.');
    if (!values.supplier) require('supplier', 'Escribe el proveedor.');
    if (!values.spendDate) require('spendDate', 'Elige la fecha.');
    else if (type === 'EXPENSE' && values.spendDate > today()) {
      require('spendDate', 'La fecha de un gasto no puede ser futura.');
    }
  });
}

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
  attachments:
    request?.attachments.map(({ fileName, sizeBytes }) => ({ fileName, sizeBytes })) ?? [],
});

export const toRequestInput = (
  type: RequestType,
  { amount, ...values }: RequestFormResult,
): RequestInput => ({ ...values, type, amountMinor: amount });
