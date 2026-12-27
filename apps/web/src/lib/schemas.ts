import { z } from 'zod';
import { parseMoney } from './format';

/** Names of teams, categories, forms, people… */
export const nameSchema = z
  .string()
  .trim()
  .min(1, 'Escribe un nombre.')
  .max(80, 'Usa como máximo 80 caracteres.');

/** Text such as "1.234,56" to cents. */
export const moneySchema = z.string().transform((text, context) => {
  const minor = parseMoney(text);
  if (minor !== null) return minor;
  context.addIssue({ code: 'custom', message: 'Escribe un importe, por ejemplo 1.200,50.' });
  return z.NEVER;
});
