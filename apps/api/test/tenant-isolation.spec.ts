import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { type Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import type { PrismaService } from '../src/database/prisma.service.js';
import { TenantDb } from '../src/database/tenant-db.js';

// Two connections for many tenants: any context left on a connection would show up.
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 2 }),
  transactionOptions: { maxWait: 20_000 },
});
const db = new TenantDb(prisma as PrismaService);

async function createTenant() {
  const tenantId = randomUUID();
  return db.run(tenantId, async (tx) => {
    await tx.tenant.create({ data: { id: tenantId, name: 'Test', currency: 'EUR' } });
    const team = await tx.team.create({ data: { tenantId, name: 'Team' } });
    const email = `${tenantId}@example.test`;
    const user = await tx.user.create({ data: { email } });
    await tx.membership.create({
      data: { tenantId, userId: user.id, name: 'User', email, role: 'EMPLOYEE' },
    });
    await tx.teamMember.create({ data: { tenantId, teamId: team.id, userId: user.id } });
    return { tenantId, teamId: team.id, userId: user.id };
  });
}

let a: Awaited<ReturnType<typeof createTenant>>;
let b: Awaited<ReturnType<typeof createTenant>>;

beforeAll(async () => {
  a = await createTenant();
  b = await createTenant();
});
afterAll(() => prisma.$disconnect());

test('a tenant only reads its own rows, even without a where clause', async () => {
  await db.run(a.tenantId, async (tx) => {
    expect((await tx.tenant.findMany()).map((t) => t.id)).toEqual([a.tenantId]);
    expect((await tx.membership.findMany()).map((m) => m.userId)).toEqual([a.userId]);
    expect((await tx.team.findMany()).map((t) => t.id)).toEqual([a.teamId]);
    expect((await tx.teamMember.findMany()).map((m) => m.userId)).toEqual([a.userId]);
    expect(await tx.team.findUnique({ where: { id: b.teamId } })).toBeNull();
  });
});

test('a tenant cannot change or insert rows of another', async () => {
  const changed = await db.run(a.tenantId, (tx) =>
    tx.team.updateMany({ where: { id: b.teamId }, data: { name: 'Hacked' } }),
  );
  expect(changed.count).toBe(0);

  await expect(
    db.run(a.tenantId, (tx) => tx.team.create({ data: { tenantId: b.tenantId, name: 'X' } })),
  ).rejects.toThrow(/row-level security/);
});

test('a row cannot reference another tenant', async () => {
  await expect(
    db.run(a.tenantId, (tx) =>
      tx.teamMember.create({
        data: { tenantId: a.tenantId, teamId: b.teamId, userId: a.userId },
      }),
    ),
  ).rejects.toMatchObject({ code: 'P2003' });
});

test('without a tenant nothing is visible, also after success and rollback', async () => {
  await db.run(a.tenantId, (tx) => tx.membership.findMany());
  await expect(db.run(a.tenantId, () => Promise.reject(new Error('rollback')))).rejects.toThrow(
    'rollback',
  );

  const counts = await Promise.all(Array.from({ length: 10 }, () => prisma.membership.count()));
  expect(counts).toEqual(Array(10).fill(0));
});

test('concurrent requests sharing connections never mix tenants', async () => {
  await Promise.all(
    Array.from({ length: 200 }, (_, i) => {
      const tenant = i % 2 === 0 ? a : b;
      return db.run(tenant.tenantId, async (tx) => {
        const first = await tx.membership.findMany();
        await new Promise((resolve) => setTimeout(resolve, i % 5));
        const second = await tx.team.findMany();
        expect(first.map((m) => m.tenantId)).toEqual([tenant.tenantId]);
        expect(second.map((t) => t.tenantId)).toEqual([tenant.tenantId]);
      });
    }),
  );
});

test('every table is protected and the API role cannot bypass it', async () => {
  // Tables read before the tenant is known. See docs/DATABASE.md.
  const globalTables = ['_prisma_migrations', 'users', 'sessions', 'credential_tokens'];
  const tables = await prisma.$queryRaw<{ name: string; rls: boolean; policies: number }[]>`
    SELECT c.relname AS name, c.relrowsecurity AS rls,
           (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
    FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')`;
  const scoped = tables.filter((t) => !globalTables.includes(t.name));
  expect(scoped.length).toBeGreaterThan(0);
  expect(scoped.filter((t) => !t.rls || t.policies === 0)).toEqual([]);

  const [role] = await prisma.$queryRaw<{ unsafe: boolean; owned: number }[]>`
    SELECT rolsuper OR rolbypassrls AS unsafe,
           (SELECT count(*)::int FROM pg_class WHERE relowner = r.oid) AS owned
    FROM pg_roles r WHERE rolname = current_user`;
  expect(role).toEqual({ unsafe: false, owned: 0 });
});

test('a tenant cannot be turned into a demo', async () => {
  await expect(
    db.run(a.tenantId, (tx) =>
      tx.tenant.update({
        where: { id: a.tenantId },
        data: { isDemo: true, demoExpiresAt: new Date() },
      }),
    ),
  ).rejects.toThrow(/permission denied/);
});

test('the company selector only reads the companies of that person', async () => {
  const asPerson = <T>(work: (tx: Prisma.TransactionClient) => Promise<T>) =>
    prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.user_id', ${a.userId}, true)`;
      return work(tx);
    });
  expect((await asPerson((tx) => tx.membership.findMany())).map((m) => m.userId)).toEqual([
    a.userId,
  ]);
  expect((await asPerson((tx) => tx.tenant.findMany())).map((t) => t.id)).toEqual([a.tenantId]);
  expect(await asPerson((tx) => tx.team.findMany())).toEqual([]);

  const changed = await asPerson((tx) => tx.membership.updateMany({ data: { role: 'ADMIN' } }));
  expect(changed.count).toBe(0);
});
