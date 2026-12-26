import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { isEmail } from 'class-validator';
import { AppModule } from '../app.module.js';
import { TenantDb } from '../database/tenant-db.js';
import { AccountsService } from '../modules/auth/accounts.service.js';
import { OrganizationService } from '../modules/organization/organization.service.js';

// Companies are created by hand: there is no public registration.
const { values } = parseArgs({
  options: {
    name: { type: 'string' },
    'admin-name': { type: 'string' },
    'admin-email': { type: 'string' },
    currency: { type: 'string', default: 'EUR' },
  },
});
const name = values.name?.trim();
const adminName = values['admin-name']?.trim();
const adminEmail = values['admin-email']?.trim().toLowerCase();
const { currency } = values;

if (!name || !adminName || !isEmail(adminEmail) || !adminEmail || !/^[A-Z]{3}$/.test(currency)) {
  console.error(
    'Usage: create-organization --name <company> --admin-name <name> --admin-email <email> [--currency EUR]',
  );
  process.exit(1);
}

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
try {
  const tenantId = randomUUID();
  const link = await app.get(TenantDb).run(tenantId, async (tx) => {
    const adminId = await app.get(OrganizationService).create(tx, {
      id: tenantId,
      name,
      currency,
      admin: { name: adminName, email: adminEmail },
    });
    return app.get(AccountsService).createLink(tx, tenantId, adminId, 'INVITE');
  });
  console.log(
    `Company created. Send this link to ${adminName}; it works once, for 7 days:\n${link}`,
  );
} finally {
  await app.close();
}
