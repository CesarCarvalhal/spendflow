import { randomUUID } from 'node:crypto';
import type { INestApplicationContext } from '@nestjs/common';
import { TenantDb, type TenantTx } from '../database/tenant-db.js';
import { AccountsService } from '../modules/auth/accounts.service.js';
import { hashPassword } from '../modules/auth/secrets.js';
import { budgetPeriod, cents, createAcme } from '../modules/demo/acme.js';
import { OrganizationService } from '../modules/organization/organization.service.js';

/** Only for local databases: the seed command refuses to run in production. */
export const SAMPLE_PASSWORD = 'spendflow-local';

/** Returns false, without changing anything, when the data is already there. */
export async function seedSampleData(
  app: INestApplicationContext,
  emailDomain: string,
): Promise<boolean> {
  const db = app.get(TenantDb);
  const accounts = app.get(AccountsService);
  const organizations = app.get(OrganizationService);
  const passwordHash = await hashPassword(SAMPLE_PASSWORD);
  const emailOf = (key: string) => `${key}@${emailDomain}`;

  const acmeId = randomUUID();
  const isNew = await db.run(acmeId, async (tx) => {
    if (await tx.user.findUnique({ where: { email: emailOf('laura') } })) return false;
    await createAcme(tx, organizations, accounts, { tenantId: acmeId, emailOf });
    await setPassword(tx, acmeId, passwordHash);
    return true;
  });
  if (!isNew) return false;

  // Laura runs Acme but is an employee here: roles belong to each company.
  const nebulaId = randomUUID();
  await db.run(nebulaId, async (tx) => {
    const adminId = await organizations.create(tx, {
      id: nebulaId,
      name: 'Estudio Nébula',
      currency: 'EUR',
      admin: { name: 'Nuria Vega', email: emailOf('nuria') },
    });
    const lauraId = await accounts.findOrCreate(tx, emailOf('laura'));
    await tx.membership.create({
      data: {
        tenantId: nebulaId,
        userId: lauraId,
        name: 'Laura Fernández',
        role: 'EMPLOYEE',
        email: emailOf('laura'),
      },
    });
    await tx.membership.updateMany({
      where: { tenantId: nebulaId },
      data: { status: 'ACTIVE', lastAccessAt: new Date() },
    });
    await setPassword(tx, nebulaId, passwordHash);
    const team = await tx.team.create({ data: { tenantId: nebulaId, name: 'Diseño' } });
    await tx.teamMember.createMany({
      data: [
        { tenantId: nebulaId, teamId: team.id, userId: adminId, isManager: true },
        { tenantId: nebulaId, teamId: team.id, userId: lauraId },
      ],
    });
    await tx.category.create({ data: { tenantId: nebulaId, name: 'Material' } });
    await tx.budget.create({
      data: { tenantId: nebulaId, teamId: team.id, ...budgetPeriod(), amountMinor: cents(6000) },
    });
  });
  // Laura uses Acme more: it is the company she enters first.
  await db.run(acmeId, (tx) =>
    tx.membership.updateMany({
      where: { tenantId: acmeId, email: emailOf('laura') },
      data: { lastAccessAt: new Date() },
    }),
  );
  return true;
}

/** Invited people choose theirs with a link. */
async function setPassword(tx: TenantTx, tenantId: string, passwordHash: string): Promise<void> {
  const active = await tx.membership.findMany({ where: { tenantId, status: 'ACTIVE' } });
  await tx.user.updateMany({
    where: { id: { in: active.map(({ userId }) => userId) }, passwordHash: null },
    data: { passwordHash },
  });
}
