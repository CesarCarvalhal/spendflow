import type { TenantTx } from '../../database/tenant-db.js';

/** Changes that could leave a company without admins wait for each other. */
export async function lockTenant(tx: TenantTx, tenantId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM tenants WHERE id = ${tenantId}::uuid FOR UPDATE`;
}

/** A role cannot change while the person is being made manager of a team. */
export async function lockMembership(
  tx: TenantTx,
  tenantId: string,
  userId: string,
): Promise<void> {
  await tx.$queryRaw`
    SELECT 1 FROM memberships
    WHERE tenant_id = ${tenantId}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
}
