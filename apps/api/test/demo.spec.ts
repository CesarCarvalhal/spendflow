import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createOpenApiDocument } from '../src/app.js';
import { Env } from '../src/config/env.js';
import { OrganizationService } from '../src/modules/organization/organization.service.js';
import { Client, createCompany, signIn, startApp, type TestApp } from './support.js';

let demo: TestApp;
let real: TestApp;
beforeAll(async () => {
  [demo, real] = await Promise.all([startApp({ demo: true }), startApp()]);
}, 30_000);
afterAll(() => Promise.all([demo.app.close(), real.app.close()]));

type Person = 'ana' | 'carlos' | 'marta' | 'laura';

/** A visitor with their own demo. */
async function visit() {
  const client = new Client(demo.url);
  expect((await client.post('/demo/sessions')).status).toBe(204);
  const { body: me } = await client.get('/auth/me');
  const get = async () => (await client.get('/demo')).body;
  const enterAs = async (key: Person) => {
    const { users } = await get();
    const { id } = users.find((user: { key: string }) => user.key === key);
    expect((await client.post('/demo/switch-user', { userId: id })).status).toBe(204);
  };
  const scenario = async (key: string) =>
    (await get()).scenarios.find((item: { key: string }) => item.key === key);
  return { client, tenantId: me.organization.id as string, me, get, enterAs, scenario };
}
type Visitor = Awaited<ReturnType<typeof visit>>;

async function decide({ client, enterAs }: Visitor, key: Person, id: string, extra = {}) {
  await enterAs(key);
  const { body } = await client.get(`/requests/${id}`);
  return client.post(`/requests/${id}/decisions`, {
    decision: 'APPROVE',
    stepId: body.currentStep.id,
    version: body.version,
    ...extra,
  });
}

const PDF = new Blob(['%PDF-1.4\n%%EOF'], { type: 'application/pdf' });
function invoice(content: Blob = PDF, fieldKey?: string) {
  const form = new FormData();
  if (fieldKey) form.append('fieldKey', fieldKey);
  form.append('file', content, 'factura.pdf');
  return form;
}

describe('guarantees', () => {
  test('without DEMO_MODE its routes do not exist', async () => {
    const company = await createCompany(real);
    const client = await signIn(real, company.admin.email);
    for (const [method, path] of [
      ['POST', '/demo/sessions'],
      ['GET', '/demo'],
      ['POST', '/demo/switch-user'],
      ['POST', '/demo/reset'],
      ['GET', '/demo/sample-invoice'],
    ] as const) {
      expect((await client.send(method, path)).status).toBe(404);
    }
    expect((await client.get('/config')).body.demoMode).toBe(false);
    expect((await new Client(demo.url).get('/config')).body).toEqual({
      demoMode: true,
      maxFiles: 5,
      maxFileMb: 2,
    });
  });

  test('it refuses to share a database with real companies', async () => {
    await createCompany(real);
    await expect(startApp({ demo: true, checkDatabase: true })).rejects.toThrow('its own database');
    const id = randomUUID();
    const admin = { name: 'Admin', email: `${id}@example.test` };
    await expect(
      demo.db.run(id, (tx) =>
        demo.app.get(OrganizationService).create(tx, { id, name: 'X', currency: 'EUR', admin }),
      ),
    ).rejects.toThrow('only admits demos');
  });

  test('switching changes the person, permissions and data, and closes the old session', async () => {
    const visitor = await visit();
    const { client, enterAs, me } = visitor;
    expect(me).toMatchObject({ user: { name: 'Ana García' }, role: 'EMPLOYEE' });
    expect((await client.get('/audit-events')).status).toBe(403);
    const before = client.cookie;

    await enterAs('laura');
    const { body } = await client.get('/auth/me');
    expect(body).toMatchObject({ user: { name: 'Laura Fernández' }, role: 'ADMIN' });
    expect(body.organization.id).toBe(visitor.tenantId);
    expect((await client.get('/audit-events')).status).toBe(200);

    const old = new Client(demo.url);
    old.cookie = before;
    expect((await old.get('/auth/me')).status).toBe(401);

    await enterAs('marta');
    expect((await client.get('/auth/me')).body.permissions).toContain('finance.review');
  });

  test('nobody can switch to someone else, nor from a real session', async () => {
    const [a, b] = await Promise.all([visit(), visit()]);
    const { users } = await b.get();
    expect((await a.client.post('/demo/switch-user', { userId: users[3].id })).status).toBe(404);
    expect((await a.client.post('/demo/switch-user', { userId: randomUUID() })).status).toBe(404);
    expect((await a.client.get('/auth/me')).body.user.id).toBe(a.me.user.id);
    expect((await a.client.get(`/requests/${(await b.scenario('laptop')).requestId}`)).status).toBe(
      404,
    );

    // A disabled person is not available either.
    await a.enterAs('laura');
    const carlos = (await a.get()).users[1].id;
    const { status } = await a.client.post(`/users/${carlos}/disable`);
    expect(status).toBeLessThan(300);
    expect((await a.client.post('/demo/switch-user', { userId: carlos })).status).toBe(404);
    expect((await a.get()).users).toHaveLength(3);

    // The same database, a session that is not a demo one.
    const company = await createCompany(real);
    const session = await signIn(real, company.admin.email);
    const intruder = new Client(demo.url);
    intruder.cookie = session.cookie;
    expect((await intruder.get('/auth/me')).status).toBe(200);
    expect((await intruder.get('/demo')).status).toBe(403);
    expect((await intruder.post('/demo/reset')).status).toBe(403);
    const target = { userId: company.admin.id };
    expect((await intruder.post('/demo/switch-user', target)).status).toBe(403);
  });

  test('there are no passwords, and nobody can set one', async () => {
    const { client, tenantId, enterAs, get } = await visit();
    const accounts = await demo.db.run(tenantId, async (tx) => {
      const members = await tx.membership.findMany();
      return tx.user.findMany({ where: { id: { in: members.map((m) => m.userId) } } });
    });
    expect(accounts.length).toBeGreaterThan(5);
    expect(accounts.filter(({ passwordHash }) => passwordHash !== null)).toEqual([]);

    await enterAs('laura');
    const { users } = await get();
    const { body } = await client.post(`/users/${users[0].id}/credential-link`);
    const token = String(body.link).split('#')[1];
    const password = 'a-long-test-password';
    for (const [path, input] of [
      ['login', { email: 'ana@acme.example', password }],
      ['credential-tokens/verify', { token }],
      ['credential-tokens/accept', { token, password }],
      ['change-password', { currentPassword: password, newPassword: password }],
    ] as const) {
      expect((await client.post(`/auth/${path}`, input)).body.code).toBe('NOT_IN_DEMO');
    }
  });

  test('only demos can be deleted, and nothing of them stays', async () => {
    const company = await createCompany(real);
    await expect(
      real.db.run(company.tenantId, (tx) =>
        tx.$executeRawUnsafe(`SELECT delete_demo('${company.tenantId}')`),
      ),
    ).rejects.toThrow('Only demo companies');

    const visitor = await visit();
    const { client, tenantId } = visitor;
    const other = await visit();
    const folder = resolve(demo.app.get(Env).UPLOADS_DIR, tenantId);
    expect(existsSync(folder)).toBe(true);
    // Something in the tables that the sample data leaves empty.
    await visitor.enterAs('laura');
    const { users } = await visitor.get();
    await client.post(`/users/${users[0].id}/credential-link`);
    const { requestId } = await visitor.scenario('trip');
    await client.post(`/requests/${requestId}/comments`, { body: 'Hola' });

    expect((await client.post('/demo/reset')).status).toBe(204);
    const { body } = await client.get('/auth/me');
    expect(body.user.name).toBe('Laura Fernández');
    expect(body.organization.id).not.toBe(tenantId);
    expect(existsSync(folder)).toBe(false);

    const tables = await demo.db.run(
      tenantId,
      (tx) => tx.$queryRaw<{ name: string }[]>`
        SELECT table_name AS name FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name = 'tenant_id'`,
    );
    expect(tables.length).toBeGreaterThan(18);
    for (const { name } of tables) {
      const [row] = await demo.db.run(tenantId, (tx) =>
        tx.$queryRawUnsafe<{ count: number }[]>(
          `SELECT count(*)::int AS count FROM ${name} WHERE tenant_id = '${tenantId}'`,
        ),
      );
      expect([name, row?.count]).toEqual([name, 0]);
    }
    const left = await demo.db.run(tenantId, (tx) =>
      tx.user.count({ where: { id: { in: users.map((u: { id: string }) => u.id) } } }),
    );
    expect(left).toBe(0);
    expect((await other.client.get('/auth/me')).status).toBe(200);
  });

  test('an expired demo closes, and the next visitor cleans it up', async () => {
    const { client, tenantId, me } = await visit();
    // The oldest one, so it is always among the first to go.
    const past = new Date(0);
    await demo.db.run(tenantId, async (tx) => {
      await tx.tenant.update({ where: { id: tenantId }, data: { demoExpiresAt: past } });
      await tx.session.updateMany({ where: { tenantId }, data: { expiresAt: past } });
    });
    expect((await client.get('/auth/me')).status).toBe(401);
    await visit();
    const isLeft = await demo.db.run(tenantId, (tx) =>
      tx.user.findUnique({ where: { id: me.user.id } }),
    );
    expect(isLeft).toBeNull();
  });

  test('demos and files are limited', async () => {
    const { client, scenario } = await visit();
    const path = `/requests/${(await scenario('laptop')).requestId}/attachments`;
    const large = new Blob(['%PDF-1.4\n', 'x'.repeat(2 * 1024 * 1024)]);
    expect((await client.upload(path, invoice(large))).body.code).toBe('FILE_TOO_LARGE');
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await client.upload(path, invoice())).status);
    expect(statuses).toEqual([201, 201, 201, 201, 201, 400]);

    const limited = await startApp({ demo: true, rateLimit: true });
    try {
      const replies = [];
      for (let i = 0; i < 11; i++) {
        replies.push((await new Client(limited.url).post('/demo/sessions')).status);
      }
      expect(replies).toEqual([...Array<number>(10).fill(204), 429]);
    } finally {
      await limited.app.close();
    }
  });

  test('without a session only a new demo and the public routes answer', async () => {
    const { paths } = createOpenApiDocument(demo.app);
    const client = new Client(demo.url);
    const routes = Object.keys(paths).filter((path) => path.startsWith('/api/v1/demo'));
    expect(routes).toHaveLength(5);
    for (const path of routes.filter((route) => !route.endsWith('/sessions'))) {
      const method = paths[path]?.get ? 'GET' : 'POST';
      expect((await client.send(method, path.replace('/api/v1', ''))).status).toBe(401);
    }
  });
});

describe('scenarios', () => {
  const budgetOf = async ({ client }: Visitor) => {
    const { body } = await client.get('/budgets');
    return body.items.find((b: { team: { name: string } }) => b.team.name === 'Ingeniería');
  };

  test('a laptop goes from draft to committed budget', async () => {
    const visitor = await visit();
    const { client, enterAs, scenario } = visitor;
    const { requestId, status } = await scenario('laptop');
    expect(status).toBe('DRAFT');
    const before = await budgetOf(visitor);

    const { body } = await client.get(`/requests/${requestId}`);
    expect(body).toMatchObject({
      amountMinor: 140_000,
      allowedActions: expect.arrayContaining(['submit']),
    });
    const sent = await client.post(`/requests/${requestId}/submit`, { version: body.version });
    expect(sent.status).toBe(200);
    for (const [index, person] of (['carlos', 'marta', 'laura'] as const).entries()) {
      expect(await scenario('laptop')).toMatchObject({
        status: 'PENDING_APPROVAL',
        approvedSteps: index,
      });
      expect((await decide(visitor, person, requestId)).status).toBe(200);
    }
    expect(await scenario('laptop')).toMatchObject({ status: 'APPROVED', approvedSteps: 3 });

    await enterAs('ana');
    const after = await budgetOf(visitor);
    expect(after.committedMinor - before.committedMinor).toBe(140_000);
    const { body: inbox } = await client.get('/notifications?unread=true');
    expect(inbox.items[0]).toMatchObject({ type: 'REQUEST_APPROVED' });
  });

  test('a travel expense is approved with its receipt', async () => {
    const visitor = await visit();
    const { requestId } = await visitor.scenario('taxi');
    const before = await budgetOf(visitor);
    await visitor.enterAs('carlos');
    const { body } = await visitor.client.get(`/requests/${requestId}`);
    const [file] = body.attachments;
    const download = await visitor.client.download(`/requests/${requestId}/attachments/${file.id}`);
    expect((await download.text()).slice(0, 5)).toBe('%PDF-');

    expect((await decide(visitor, 'carlos', requestId)).status).toBe(200);
    expect((await visitor.scenario('taxi')).status).toBe('APPROVED');
    const after = await budgetOf(visitor);
    expect(after.consumedMinor - before.consumedMinor).toBe(3850);
  });

  test('a returned expense is corrected with the sample invoice and sent again', async () => {
    const visitor = await visit();
    const { client, scenario } = visitor;
    const { requestId, status } = await scenario('trip');
    expect(status).toBe('RETURNED');
    const { body } = await client.get(`/requests/${requestId}`);
    const send = (version: number) => client.post(`/requests/${requestId}/submit`, { version });
    expect((await send(body.version)).body.errors).toMatchObject([
      { path: 'customValues.f_receipt' },
    ]);

    const sample = await (await client.download('/demo/sample-invoice')).blob();
    const path = `/requests/${requestId}/attachments`;
    expect((await client.upload(path, invoice(sample, 'f_receipt'))).status).toBe(201);
    const { version } = (await client.get(`/requests/${requestId}`)).body;
    expect((await send(version)).status).toBe(200);
    expect(await scenario('trip')).toMatchObject({ status: 'PENDING_APPROVAL', approvedSteps: 0 });
    expect((await decide(visitor, 'carlos', requestId)).status).toBe(200);
    expect(await scenario('trip')).toMatchObject({ status: 'APPROVED', approvedSteps: 1 });
  });
});
