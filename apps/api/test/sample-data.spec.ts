import { randomUUID } from 'node:crypto';
import { SAMPLE_PASSWORD, seedSampleData } from '../src/cli/sample-data.js';
import { type Client, createCompany, signIn, startApp, type TestApp } from './support.js';

// The sample company has every status, role and kind of step: a good place to check who sees what.
let server: TestApp;
let as: Record<'ana' | 'carlos' | 'marta' | 'laura' | 'nuria', Client>;
const domain = `${randomUUID()}.example`;

interface Item {
  id: string;
  number: number;
  title: string;
  status: string;
  requester: { name: string };
  team: { name: string };
}

const all = async (client: Client, query = ''): Promise<Item[]> => {
  const { body } = await client.get(`/requests?pageSize=100${query}`);
  return body.items as Item[];
};
const unique = (values: string[]) => [...new Set(values)].sort();

beforeAll(async () => {
  server = await startApp();
  expect(await seedSampleData(server.app, domain)).toBe(true);
  const enter = (key: string) => signIn(server, `${key}@${domain}`, SAMPLE_PASSWORD);
  const [ana, carlos, marta, laura, nuria] = await Promise.all(
    ['ana', 'carlos', 'marta', 'laura', 'nuria'].map(enter),
  );
  as = { ana, carlos, marta, laura, nuria } as typeof as;
}, 30_000);
afterAll(() => server.app.close());

test('running it again changes nothing', async () => {
  expect(await seedSampleData(server.app, domain)).toBe(false);
});

describe('requests', () => {
  test('each person sees what their role allows', async () => {
    const [ana, carlos, marta, laura, nuria] = await Promise.all(
      Object.values(as).map((client) => all(client)),
    );
    expect(unique(ana!.map(({ requester }) => requester.name))).toEqual(['Ana García']);
    expect(ana!.map(({ status }) => status)).toContain('DRAFT');

    expect(unique(carlos!.map(({ team }) => team.name))).toEqual(['Ingeniería', 'Marketing']);
    expect(carlos!.map(({ status }) => status)).not.toContain('DRAFT');

    expect(marta!).toHaveLength(laura!.length - 1);
    expect(marta!.map(({ status }) => status)).not.toContain('DRAFT');
    expect(unique(laura!.map(({ team }) => team.name))).toHaveLength(3);
    expect(nuria).toEqual([]);
  });

  test('what a person cannot see does not exist for them', async () => {
    const everything = await all(as.laura);
    const idOf = (title: string) => everything.find((item) => item.title === title)?.id;
    const laptop = idOf('Portátil para desarrollo');
    const draft = idOf('Auriculares con cancelación de ruido');
    const office = idOf('Material de oficina trimestral');
    const status = async (client: Client, id?: string) =>
      (await client.get(`/requests/${id}`)).status;

    expect(await status(as.ana, laptop)).toBe(200);
    expect(await status(as.ana, office)).toBe(404);
    expect(await status(as.carlos, draft)).toBe(404);
    expect(await status(as.carlos, office)).toBe(404);
    expect(await status(as.marta, draft)).toBe(404);
    expect(await status(as.nuria, laptop)).toBe(404);
  });

  test('a step assigned by name gives access to that request only', async () => {
    const [laptop] = await all(as.laura, '&search=portátil');
    const { body: admin } = await as.laura.get('/auth/me');
    const { body: detail } = await as.laura.get(`/requests/${laptop?.id}`);
    expect(detail.steps.at(-1).assignee.id).toBe(admin.user.id);

    // Diego has nothing to do with the laptop until a step carries his name.
    const diego = await signIn(server, `diego@${domain}`, SAMPLE_PASSWORD);
    const { body: me } = await diego.get('/auth/me');
    expect((await diego.get(`/requests/${laptop?.id}`)).status).toBe(404);
    const before = (await all(diego)).length;
    await server.db.run(admin.organization.id, (tx) =>
      tx.approvalStep.update({
        where: { id: detail.steps.at(-1).id },
        data: { assigneeId: me.user.id },
      }),
    );
    expect((await diego.get(`/requests/${laptop?.id}`)).status).toBe(200);
    expect(await all(diego)).toHaveLength(before + 1);
  });

  test('filters, search, order and pages', async () => {
    const [latest] = await all(as.laura);
    expect(await all(as.laura, `&search=sf-${latest?.number}`)).toMatchObject([
      { id: latest?.id, title: 'Portátil para desarrollo' },
    ]);
    expect(await all(as.laura, '&search=100%25')).toEqual([]);
    expect(unique((await all(as.laura, '&status=RETURNED')).map((r) => r.status))).toEqual([
      'RETURNED',
    ]);
    const own = await all(as.marta, '&mine=true');
    expect(unique(own.map(({ requester }) => requester.name))).toEqual(['Marta Ruiz']);

    const { body } = await as.laura.get('/requests?sort=-amountMinor&pageSize=2&page=2');
    const amounts = (await as.laura.get('/requests?sort=-amountMinor&pageSize=4')).body.items;
    expect(body.items).toEqual(amounts.slice(2));
    expect((await as.laura.get('/requests?sort=tenantId')).status).toBe(400);
    expect((await as.laura.get('/requests?from=2026-02-30')).status).toBe(400);
  });

  test('the detail has the steps, the form and the linked purchase', async () => {
    const [expense] = await all(as.laura, '&search=factura');
    const { body } = await as.laura.get(`/requests/${expense?.id}`);
    expect(body).toMatchObject({
      type: 'EXPENSE',
      amountMinor: 94_800,
      currency: 'EUR',
      purchase: { title: 'Suscripción a herramienta de analítica' },
      steps: [
        { type: 'TEAM_MANAGER', status: 'APPROVED', decidedBy: { name: 'Carlos Martínez' } },
        { type: 'FINANCE', status: 'APPROVED', decidedBy: { name: 'Marta Ruiz' } },
      ],
      currentStep: null,
    });
  });
});

describe('budgets', () => {
  test('totals come from the entries and add up', async () => {
    const { body } = await as.marta.get('/budgets');
    expect(body.items).toHaveLength(3);
    for (const budget of body.items) {
      expect(budget.amountMinor).toBe(
        budget.availableMinor + budget.committedMinor + budget.consumedMinor,
      );
    }
    expect(body.items).toContainEqual(
      expect.objectContaining({
        team: expect.objectContaining({ name: 'Ingeniería' }),
        committedMinor: 148_400,
        consumedMinor: 1_967_000,
        consumedPercent: 40,
      }),
    );
  });

  test('people see the budgets of their teams, never those of another company', async () => {
    const { body: all } = await as.laura.get('/budgets');
    const { body: own } = await as.ana.get('/budgets');
    expect(own.items.map((b: Item) => b.team.name)).toEqual(['Ingeniería']);
    const hidden = all.items.find((b: Item) => b.team.name === 'Marketing');
    expect((await as.ana.get(`/budgets/${hidden.id}`)).status).toBe(404);
    expect((await as.nuria.get(`/budgets/${hidden.id}`)).status).toBe(404);
    expect((await as.laura.get('/budgets?on=2001-01-01')).body.total).toBe(0);
  });
});

describe('notifications', () => {
  test('each person reads and marks only their own', async () => {
    const { body: list } = await as.ana.get('/notifications?unread=true');
    const [first] = list.items as { id: string }[];
    const count = async (client: Client) =>
      (await client.get('/notifications/unread-count')).body.count as number;
    expect(await count(as.ana)).toBe(list.total);

    expect((await as.carlos.post(`/notifications/${first?.id}/read`)).status).toBe(404);
    expect((await as.nuria.post(`/notifications/${first?.id}/read`)).status).toBe(404);
    expect((await as.ana.post(`/notifications/${first?.id}/read`)).status).toBe(204);
    expect(await count(as.ana)).toBe(list.total - 1);

    const others = await count(as.carlos);
    expect(others).toBeGreaterThan(0);
    await as.ana.post('/notifications/read-all');
    expect([await count(as.ana), await count(as.carlos)]).toEqual([0, others]);
  });
});

test('the audit log keeps the status before and after, and the reason', async () => {
  const [chair] = await all(as.laura, '&search=silla');
  const { body } = await as.laura.get(`/audit-events?entityId=${chair?.id}`);
  expect(body.items[0]).toMatchObject({
    action: 'request.rejected',
    actor: { name: 'Carlos Martínez' },
    fromStatus: 'PENDING_APPROVAL',
    toStatus: 'REJECTED',
    comment: expect.stringContaining('almacén'),
  });
});

test('history cannot be rewritten, not even by the API', async () => {
  const company = await createCompany(server);
  const attempts = ['audit_events', 'budget_entries', 'request_comments'].flatMap((table) => [
    `DELETE FROM ${table}`,
    `UPDATE ${table} SET tenant_id = tenant_id`,
  ]);
  for (const sql of attempts) {
    await expect(
      server.db.run(company.tenantId, (tx) => tx.$executeRawUnsafe(sql)),
    ).rejects.toThrow(/permission denied/);
  }
});
