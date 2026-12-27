import type { RequestType } from '../../generated/prisma/enums.js';

interface RuleConditions {
  isDefault: boolean;
  priority: number;
  requestType: RequestType | null;
  teamId: string | null;
  categoryId: string | null;
  aboveAmountMinor: bigint | null;
}

interface RuleSubject {
  type: RequestType;
  teamId: string;
  categoryId: string;
  amountMinor: bigint;
}

/** Only the first rule that matches applies. The default one has no conditions and goes last. */
export function pickRule<T extends RuleConditions>(
  rules: readonly T[],
  request: RuleSubject,
): T | undefined {
  return rules
    .toSorted((a, b) => Number(a.isDefault) - Number(b.isDefault) || a.priority - b.priority)
    .find(
      (rule) =>
        (rule.requestType === null || rule.requestType === request.type) &&
        (rule.teamId === null || rule.teamId === request.teamId) &&
        (rule.categoryId === null || rule.categoryId === request.categoryId) &&
        (rule.aboveAmountMinor === null || request.amountMinor > rule.aboveAmountMinor),
    );
}
