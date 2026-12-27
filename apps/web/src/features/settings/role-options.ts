import { ROLES } from '@spendflow/shared';
import { ROLE_LABELS } from '@/lib/labels';

export const ROLE_OPTIONS = ROLES.map((role) => ({ id: role, name: ROLE_LABELS[role] }));
