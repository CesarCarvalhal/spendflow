import { randomUUID } from 'node:crypto';
import {
  type Client,
  type Company,
  createCompany,
  type Member,
  signIn,
  startApp,
  type TestApp,
} from './support.js';

let server: TestApp;
let a: Company;
let b: Company;
let admin: Client;
let manager: Member;
let employee: Member;
let finance: Member;

beforeAll(async () => {
  server = await startApp();
  [a, b] = await Promise.all([createCompany(server), createCompany(server)]);
  manager = await a.addPerson('MANAGER');
  employee = await a.addPerson('EMPLOYEE');
  finance = await a.addPerson('EMPLOYEE', { granted: ['finance.review'] });
  admin = await signIn(server, a.admin.email);
});
afterAll(() => server.app.close());

const name = () => `Name ${randomUUID()}`;

test('only admins manage people, teams, settings and audit', async () => {
  const team = await a.addTeam();
  const target = (await a.addPerson('EMPLOYEE')).id;
  const { body: category } = await admin.post('/categories', { name: name() });
  const { body: forms } = await admin.get('/forms');
  const routes: [string, string, unknown?][] = [
    ['GET', '/users'],
    ['GET', `/users/${target}`],
    ['POST', '/users', { name: 'X', email: `${randomUUID()}@example.test`, role: 'EMPLOYEE' }],
    ['PATCH', `/users/${target}`, { name: 'Renamed' }],
    ['PUT', `/users/${target}/permissions`, { permissions: [] }],
    ['POST', `/users/${target}/credential-link`],
    ['POST', `/users/${target}/disable`],
    ['POST', `/users/${target}/enable`],
    ['POST', '/teams', { name: name() }],
    ['PATCH', `/teams/${team}`, { name: name() }],
    ['PUT', `/teams/${team}/members/${target}`, { isManager: false }],
    ['DELETE', `/teams/${team}/members/${target}`],
    ['POST', `/teams/${team}/archive`],
    ['POST', `/teams/${team}/unarchive`],
    ['POST', '/categories', { name: name() }],
    ['PATCH', `/categories/${category.id}`, { name: name() }],
    ['POST', `/categories/${category.id}/archive`],
    ['POST', `/categories/${category.id}/unarchive`],
    ['GET', '/forms'],
    ['GET', `/forms/${forms.items[0].id}/versions`],
    ['GET', '/approval-rules'],
    ['GET', '/organization'],
    ['PATCH', '/organization', { budgetAlertThresholds: [90, 50] }],
    ['GET', '/audit-events'],
  ];
  const others = await Promise.all(
    [manager, employee, finance].map(({ email }) => signIn(server, email)),
  );
  for (const [method, path, body] of routes) {
    const denied = await Promise.all(others.map((client) => client.send(method, path, body)));
    expect([method, path, ...denied.map(({ status }) => status)]).toEqual([
      method,
      path,
      403,
      403,
      403,
    ]);
    const { status } = await admin.send(method, path, body);
    expect([method, path, status < 300]).toEqual([method, path, true]);
  }
});

test('nothing from another company can be read or changed', async () => {
  const stranger = b.admin.id;
  const adminB = await signIn(server, b.admin.email);
  const teamB = await b.addTeam();
  const teamA = await a.addTeam();
  const { body: categoryB } = await adminB.post('/categories', { name: name() });
  const { body: formsB } = await adminB.get('/forms');
  const routes: [string, string, unknown?][] = [
    ['GET', `/users/${stranger}`],
    ['PATCH', `/users/${stranger}`, { name: 'Hacked' }],
    ['PUT', `/users/${stranger}/permissions`, { permissions: ['finance.review'] }],
    ['POST', `/users/${stranger}/credential-link`],
    ['POST', `/users/${stranger}/disable`],
    ['POST', `/users/${stranger}/enable`],
    ['GET', `/teams/${teamB}`],
    ['PATCH', `/teams/${teamB}`, { name: 'Hacked' }],
    ['POST', `/teams/${teamB}/archive`],
    ['POST', `/teams/${teamB}/unarchive`],
    ['PUT', `/teams/${teamB}/members/${employee.id}`, { isManager: false }],
    ['PUT', `/teams/${teamA}/members/${stranger}`, { isManager: false }],
    ['DELETE', `/teams/${teamB}/members/${stranger}`],
    ['PATCH', `/categories/${categoryB.id}`, { name: 'Hacked' }],
    ['POST', `/categories/${categoryB.id}/archive`],
    ['POST', `/categories/${categoryB.id}/unarchive`],
    ['GET', `/forms/${formsB.items[0].id}/versions`],
    ['GET', `/forms/resolve?type=PURCHASE&categoryId=${categoryB.id}`],
  ];
  for (const [method, path, body] of routes) {
    const reply = await admin.send(method, path, body);
    expect([method, path, reply.status]).toEqual([method, path, 404]);
  }

  const ids = async (path: string) =>
    ((await admin.get(`${path}?pageSize=100`)).body.items as { id: string }[]).map(({ id }) => id);
  expect(await ids('/users')).not.toContain(stranger);
  expect(await ids('/teams')).not.toContain(teamB);
  expect(await ids('/categories')).not.toContain(categoryB.id);
  const { body } = await admin.get(`/audit-events?entityId=${categoryB.id}`);
  expect(body.total).toBe(0);
});

describe('people', () => {
  test('lists with filters and pages', async () => {
    const page = await admin.get('/users?role=EMPLOYEE&status=ACTIVE&pageSize=1&page=2');
    expect(page.body).toMatchObject({ page: 2, pageSize: 1, items: [{ role: 'EMPLOYEE' }] });
    expect(page.body.total).toBeGreaterThan(1);
    const search = await admin.get(`/users?search=${finance.email.slice(0, 30).toUpperCase()}`);
    expect(search.body.items).toMatchObject([
      { id: finance.id, grantedPermissions: ['finance.review'] },
    ]);
    expect((await admin.get('/users?pageSize=101')).status).toBe(400);
  });

  test('an email is invited once per company, whatever its case', async () => {
    const body = { name: 'X', email: employee.email.toUpperCase(), role: 'EMPLOYEE' };
    expect((await admin.post('/users', body)).body.code).toBe('DUPLICATE_VALUE');
  });

  test('changing role or permissions signs the person out and is audited', async () => {
    const person = await a.addPerson('MANAGER');
    const team = await a.addTeam({ [person.id]: true });

    const first = await signIn(server, person.email);
    expect((await admin.patch(`/users/${person.id}`, { role: 'EMPLOYEE' })).body.role).toBe(
      'EMPLOYEE',
    );
    expect((await first.get('/auth/me')).status).toBe(401);
    const { body } = await admin.get(`/teams/${team}`);
    expect(body.members).toMatchObject([{ id: person.id, isManager: false }]);

    const second = await signIn(server, person.email);
    await admin.put(`/users/${person.id}/permissions`, { permissions: ['budgets.manage'] });
    expect((await second.get('/auth/me')).status).toBe(401);
    const third = await signIn(server, person.email);
    expect((await third.get('/auth/me')).body.permissions).toEqual([
      'requests.create',
      'budgets.manage',
    ]);

    const events = await admin.get(`/audit-events?entityId=${person.id}`);
    expect(events.body.items).toMatchObject([
      {
        action: 'user.permissions_changed',
        actor: { id: a.admin.id },
        data: { added: ['budgets.manage'], removed: [] },
      },
      { action: 'user.role_changed', data: { from: 'MANAGER', to: 'EMPLOYEE' } },
    ]);
  });

  test('only two permissions can be granted', async () => {
    const url = `/users/${employee.id}/permissions`;
    expect((await admin.put(url, { permissions: ['org.manage'] })).status).toBe(400);
    await expect(
      server.db.run(a.tenantId, (tx) =>
        tx.userPermission.create({
          data: {
            tenantId: a.tenantId,
            userId: employee.id,
            permission: 'org.manage',
            grantedById: a.admin.id,
          },
        }),
      ),
    ).rejects.toThrow(/user_permissions_permission_check/);
  });

  test('nobody changes their own role or permissions', async () => {
    const url = `/users/${a.admin.id}`;
    expect((await admin.patch(url, { role: 'EMPLOYEE' })).status).toBe(403);
    expect((await admin.put(`${url}/permissions`, { permissions: [] })).status).toBe(403);
  });

  test('a company always keeps an active admin, also with simultaneous changes', async () => {
    const company = await createCompany(server);
    const first = await signIn(server, company.admin.email);
    const alone = await first.post(`/users/${company.admin.id}/disable`);
    expect([alone.status, alone.body.code]).toEqual([409, 'LAST_ADMIN']);

    const other = await company.addPerson('ADMIN');
    const second = await signIn(server, other.email);
    await Promise.all([
      first.post(`/users/${other.id}/disable`),
      second.post(`/users/${company.admin.id}/disable`),
    ]);
    const active = await server.db.run(company.tenantId, (tx) =>
      tx.membership.count({ where: { role: 'ADMIN', status: 'ACTIVE' } }),
    );
    expect(active).toBe(1);
  });

  test('disabling signs out, and enabling respects a pending invitation', async () => {
    const person = await a.addPerson('EMPLOYEE');
    const client = await signIn(server, person.email);
    expect((await admin.post(`/users/${person.id}/disable`)).body.status).toBe('DISABLED');
    expect((await client.get('/auth/me')).status).toBe(401);
    expect((await admin.post(`/users/${person.id}/credential-link`)).status).toBe(409);
    expect((await admin.post(`/users/${person.id}/enable`)).body.status).toBe('ACTIVE');

    const email = `${randomUUID()}@example.test`;
    const { body } = await admin.post('/users', { name: 'X', email, role: 'EMPLOYEE' });
    await admin.post(`/users/${body.user.id}/disable`);
    expect((await admin.post(`/users/${body.user.id}/enable`)).body.status).toBe('INVITED');
  });
});

describe('teams', () => {
  test('people see their own teams; finance and admins see all', async () => {
    const own = await a.addTeam({ [employee.id]: false });
    const other = await a.addTeam();
    const client = await signIn(server, employee.email);
    const list = await client.get('/teams');
    expect(list.body.items.map((team: { id: string }) => team.id)).toEqual([own]);
    expect((await client.get(`/teams/${other}`)).status).toBe(404);
    const reviewer = await signIn(server, finance.email);
    expect((await reviewer.get(`/teams/${other}`)).status).toBe(200);

    await admin.post(`/teams/${own}/archive`);
    expect((await client.get('/teams?includeArchived=true')).body.total).toBe(0);
  });

  test('an employee cannot lead a team', async () => {
    const team = await a.addTeam();
    const lead = (id: string) => admin.put(`/teams/${team}/members/${id}`, { isManager: true });
    expect((await lead(employee.id)).body.errors).toEqual([
      { path: 'isManager', code: 'roleCannotManage' },
    ]);
    expect((await lead(manager.id)).body.members).toMatchObject([{ isManager: true }]);
  });

  test('names are unique inside the company only', async () => {
    const shared = { name: name() };
    const adminB = await signIn(server, b.admin.email);
    expect((await admin.post('/teams', shared)).status).toBe(201);
    expect((await admin.post('/teams', shared)).body.code).toBe('DUPLICATE_VALUE');
    expect((await adminB.post('/teams', shared)).status).toBe(201);
    expect((await admin.post('/teams', { name: '   ' })).status).toBe(400);
    expect((await admin.post('/teams', { name: 'a\u0000b' })).status).toBe(400);
    expect((await admin.get('/users?search=%00')).status).toBe(400);
  });
});

describe('settings', () => {
  test('thresholds are validated and stored in order', async () => {
    const save = (budgetAlertThresholds: number[]) =>
      admin.patch('/organization', { budgetAlertThresholds });
    expect((await save([100, 60])).body.budgetAlertThresholds).toEqual([60, 100]);
    for (const invalid of [[], [0], [101], [50, 50], [1, 2, 3, 4, 5, 6]]) {
      expect((await save(invalid)).status).toBe(400);
    }
    expect((await admin.patch('/organization', { currency: 'USD' })).status).toBe(400);
    expect((await admin.patch('/organization', { name: null })).status).toBe(400);

    const count = async () =>
      (await admin.get('/audit-events?action=organization.updated')).body.total as number;
    const before = await count();
    expect((await admin.patch('/organization', {})).status).toBe(200);
    expect(await count()).toBe(before);
  });

  test('a new company can already resolve forms and rules', async () => {
    const { body: category } = await admin.post('/categories', { name: name() });
    const client = await signIn(server, employee.email);
    const resolve = () => client.get(`/forms/resolve?type=EXPENSE&categoryId=${category.id}`);
    expect((await resolve()).body).toMatchObject({ version: 1, isCurrent: true, fields: [] });
    expect((await admin.get('/approval-rules')).body.items).toMatchObject([
      { isDefault: true, steps: [{ type: 'TEAM_MANAGER', assignee: null }] },
    ]);

    await admin.post(`/categories/${category.id}/archive`);
    expect((await resolve()).status).toBe(404);
    const visible = await client.get('/categories?includeArchived=true&pageSize=100');
    expect(visible.body.items).not.toContainEqual(expect.objectContaining({ id: category.id }));
  });
});
