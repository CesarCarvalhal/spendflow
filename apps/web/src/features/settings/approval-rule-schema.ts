import { z } from 'zod';
import type { ApprovalRule, ApprovalRuleInput, OrganizationUser } from '@/lib/api/types';
import { formatMoney, parseMoney, toMoneyInput } from '@/lib/format';
import { TYPE_LABELS } from '@/lib/labels';
import { nameSchema } from '@/lib/schemas';

export const MAX_STEPS = 5;

export const ruleSchema = z.object({
  name: nameSchema,
  isActive: z.boolean(),
  /** An empty condition matches everything. */
  requestType: z.enum(['', 'PURCHASE', 'EXPENSE']),
  teamId: z.string(),
  categoryId: z.string(),
  amount: z
    .string()
    .refine(
      (text) => !text.trim() || parseMoney(text) !== null,
      'Escribe un importe, por ejemplo 1.200,50.',
    ),
  steps: z
    .array(
      z.object({
        type: z.enum(['TEAM_MANAGER', 'FINANCE', 'SPECIFIC_USER']),
        assigneeId: z.string(),
      }),
    )
    .min(1, 'Añade al menos un paso.')
    .max(MAX_STEPS, `Usa como máximo ${MAX_STEPS} pasos.`)
    .superRefine((steps, context) => {
      const assignees = steps.map(({ type, assigneeId }) =>
        type === 'SPECIFIC_USER' ? assigneeId : null,
      );
      const types = steps.map(({ type }) => type);
      assignees.forEach((id, index) => {
        if (id === null) {
          if (types.indexOf(steps[index]!.type) < index) {
            context.addIssue({
              code: 'custom',
              path: [index, 'type'],
              message: 'Ya está en otro paso.',
            });
          }
          return;
        }
        const message = !id
          ? 'Elige a la persona.'
          : assignees.indexOf(id) < index
            ? 'Ya decide otro paso: nadie puede decidir dos de la misma solicitud.'
            : null;
        if (message) {
          context.addIssue({ code: 'custom', path: [index, 'assigneeId'], message });
        }
      });
    }),
});
export type RuleValues = z.infer<typeof ruleSchema>;

export const toRuleValues = (rule: ApprovalRule | null): RuleValues => ({
  name: rule?.name ?? '',
  isActive: rule?.isActive ?? true,
  requestType: rule?.requestType ?? '',
  teamId: rule?.team?.id ?? '',
  categoryId: rule?.category?.id ?? '',
  amount: toMoneyInput(rule?.aboveAmountMinor ?? null),
  steps: rule?.steps.map(({ type, assignee }) => ({ type, assigneeId: assignee?.id ?? '' })) ?? [
    { type: 'TEAM_MANAGER', assigneeId: '' },
  ],
});

export const toRuleInput = ({
  name,
  isActive,
  requestType,
  teamId,
  categoryId,
  amount,
  steps,
}: RuleValues): ApprovalRuleInput => ({
  name,
  isActive,
  requestType: requestType || null,
  teamId: teamId || null,
  categoryId: categoryId || null,
  aboveAmountMinor: parseMoney(amount),
  steps: steps.map(({ type, assigneeId }) => ({
    type,
    assigneeId: type === 'SPECIFIC_USER' ? assigneeId : null,
  })),
});

/** When the rule applies, in words. */
export function describeRule(rule: ApprovalRule): string {
  if (rule.isDefault) return 'Cuando no se cumple ninguna otra';
  const conditions = [
    rule.requestType && `Solo de tipo ${TYPE_LABELS[rule.requestType].toLowerCase()}`,
    rule.team && `Equipo ${rule.team.name}`,
    rule.category && `Categoría ${rule.category.name}`,
    rule.aboveAmountMinor !== null && `Más de ${formatMoney(rule.aboveAmountMinor)}`,
  ].filter(Boolean);
  return conditions.join(' · ') || 'Todas las solicitudes';
}

/** Whether the person can decide some step. */
export const canDecide = ({ role, status, grantedPermissions }: OrganizationUser): boolean =>
  status === 'ACTIVE' && (role !== 'EMPLOYEE' || grantedPermissions.includes('finance.review'));
