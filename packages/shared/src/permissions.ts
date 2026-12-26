export const ROLES = ['EMPLOYEE', 'MANAGER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'requests.create',
  'requests.decide',
  'finance.review',
  'budgets.manage',
  'org.manage',
  'settings.manage',
  'audit.read',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** The only permissions an admin can grant to a person on top of their role. */
export const GRANTABLE_PERMISSIONS = [
  'finance.review',
  'budgets.manage',
] as const satisfies readonly Permission[];
export type GrantablePermission = (typeof GRANTABLE_PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  EMPLOYEE: ['requests.create'],
  MANAGER: ['requests.create', 'requests.decide'],
  ADMIN: PERMISSIONS,
};

export function effectivePermissions(
  role: Role,
  granted: readonly GrantablePermission[],
): ReadonlySet<Permission> {
  return new Set([...ROLE_PERMISSIONS[role], ...granted]);
}
