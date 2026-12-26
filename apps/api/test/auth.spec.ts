import { randomUUID } from 'node:crypto';
import { PrismaService } from '../src/database/prisma.service.js';
import { hashToken } from '../src/modules/auth/secrets.js';
import {
  Client,
  type Company,
  createCompany,
  PASSWORD,
  signIn,
  startApp,
  type TestApp,
} from './support.js';

let server: TestApp;
let a: Company;
let b: Company;

beforeAll(async () => {
  server = await startApp();
  [a, b] = await Promise.all([createCompany(server), createCompany(server)]);
});
afterAll(() => server.app.close());

const tokenOf = (link: string) => link.split('#')[1] ?? '';
const NEW_PASSWORD = 'another-long-password';

describe('sign in', () => {
  test('opens a session with a protected cookie', async () => {
    const client = new Client(server.url);
    const login = await client.post('/auth/login', {
      email: a.admin.email.toUpperCase(),
      password: PASSWORD,
    });
    expect(login.status).toBe(204);
    expect(login.headers.getSetCookie()[0]).toMatch(/HttpOnly; SameSite=Lax/);

    const { body } = await client.get('/auth/me');
    expect(body).toMatchObject({
      user: { id: a.admin.id, email: a.admin.email },
      role: 'ADMIN',
      organization: { id: a.tenantId, currency: 'EUR' },
      organizations: [{ id: a.tenantId }],
    });
    expect(JSON.stringify(body)).not.toMatch(/password|hash/i);
  });

  test('fails the same way for a wrong password, an unknown email and a disabled person', async () => {
    const person = await a.addPerson('EMPLOYEE');
    const admin = await signIn(server, a.admin.email);
    await admin.post(`/users/${person.id}/disable`);

    const client = new Client(server.url);
    const replies = await Promise.all(
      [
        { email: a.admin.email, password: 'not the password' },
        { email: `${randomUUID()}@example.test`, password: PASSWORD },
        { email: person.email, password: PASSWORD },
      ].map((body) => client.post('/auth/login', body)),
    );
    for (const { status, body } of replies) {
      expect([status, body.code, body.detail]).toEqual([
        401,
        'INVALID_CREDENTIALS',
        replies[0]?.body.detail,
      ]);
    }
  });

  test('ends on sign out, after 12 idle hours and after 7 days', async () => {
    const prisma = server.app.get(PrismaService);
    const hours = (count: number) => new Date(Date.now() - count * 3_600_000);
    const endings: ((client: Client) => Promise<unknown>)[] = [
      (client) => client.post('/auth/logout'),
      (client) => expire(client, { lastUsedAt: hours(12.1) }),
      (client) => expire(client, { expiresAt: hours(0) }),
    ];
    const expire = (client: Client, data: { lastUsedAt?: Date; expiresAt?: Date }) =>
      prisma.session.update({
        where: { tokenHash: hashToken(client.cookie.split('=')[1] ?? '') },
        data,
      });
    for (const end of endings) {
      const client = await signIn(server, a.admin.email);
      const { cookie } = client;
      expect((await client.get('/auth/me')).status).toBe(200);
      await end(client);
      client.cookie = cookie;
      expect((await client.get('/auth/me')).status).toBe(401);
    }
  });

  test('rejects changes that come from another site', async () => {
    const admin = await signIn(server, a.admin.email);
    const post = (origin: string) =>
      admin.send('POST', '/teams', { name: `Team ${randomUUID()}` }, { origin });
    expect((await post('https://evil.example')).status).toBe(403);
    expect((await post('null')).status).toBe(403);
    expect((await post('http://localhost:5175')).status).toBe(201);
  });

  test('limits the attempts', async () => {
    const limited = await startApp({ rateLimit: true });
    try {
      const client = new Client(limited.url);
      const statuses: number[] = [];
      for (let attempt = 0; attempt < 11; attempt++) {
        const body = { email: a.admin.email, password: 'wrong' };
        statuses.push((await client.post('/auth/login', body)).status);
      }
      expect(statuses).toEqual([...Array<number>(10).fill(401), 429]);
    } finally {
      await limited.app.close();
    }
  });

  test('changing the password closes the other sessions', async () => {
    const person = await a.addPerson('EMPLOYEE');
    const here = await signIn(server, person.email);
    const elsewhere = await signIn(server, person.email);
    const change = (currentPassword: string, newPassword: string) =>
      here.post('/auth/change-password', { currentPassword, newPassword });

    expect((await change('wrong', NEW_PASSWORD)).body.code).toBe('INVALID_CREDENTIALS');
    expect((await change(PASSWORD, 'short')).status).toBe(400);
    expect((await change(PASSWORD, NEW_PASSWORD)).status).toBe(204);
    expect((await here.get('/auth/me')).status).toBe(200);
    expect((await elsewhere.get('/auth/me')).status).toBe(401);
    await signIn(server, person.email, NEW_PASSWORD);
  });
});

describe('several companies', () => {
  test('role and permissions belong to each company', async () => {
    const person = await a.addPerson('ADMIN');
    await b.addPerson('EMPLOYEE', { email: person.email });
    const client = await signIn(server, person.email);
    await client.post('/auth/switch-organization', { organizationId: a.tenantId });
    expect((await client.get('/users')).status).toBe(200);

    const before = client.cookie;
    const change = await client.post('/auth/switch-organization', { organizationId: b.tenantId });
    expect(change.status).toBe(204);
    const { body } = await client.get('/auth/me');
    expect(body).toMatchObject({ role: 'EMPLOYEE', organization: { id: b.tenantId } });
    expect(body.organizations).toHaveLength(2);
    expect((await client.get('/users')).status).toBe(403);

    // The previous token stops working, and the next sign in goes to the last company used.
    const old = new Client(server.url);
    old.cookie = before;
    expect((await old.get('/auth/me')).status).toBe(401);
    const again = await signIn(server, person.email);
    expect((await again.get('/auth/me')).body.organization.id).toBe(b.tenantId);
  });

  test('nobody enters a company they do not belong to or were disabled in', async () => {
    const person = await a.addPerson('EMPLOYEE');
    const client = await signIn(server, person.email);
    const enter = () => client.post('/auth/switch-organization', { organizationId: b.tenantId });
    expect((await enter()).status).toBe(404);

    await b.addPerson('EMPLOYEE', { email: person.email });
    const admin = await signIn(server, b.admin.email);
    await admin.post(`/users/${person.id}/disable`);
    expect((await enter()).status).toBe(404);
    expect((await client.get('/auth/me')).body.organization.id).toBe(a.tenantId);
  });
});

describe('invitations and password links', () => {
  const invite = async (company: Company, email = `new-${randomUUID()}@example.test`) => {
    const admin = await signIn(server, company.admin.email);
    const { status, body } = await admin.post('/users', { name: 'New', email, role: 'EMPLOYEE' });
    expect(status).toBe(201);
    return { admin, email, id: body.user.id as string, token: tokenOf(body.link) };
  };
  const accept = async (token: string, password: string) => {
    const client = new Client(server.url);
    return {
      client,
      reply: await client.post('/auth/credential-tokens/accept', { token, password }),
    };
  };

  test('a new person sets a password once and enters', async () => {
    const { email, token } = await invite(a);
    const verify = await new Client(server.url).post('/auth/credential-tokens/verify', { token });
    expect(verify.body).toMatchObject({ purpose: 'INVITE', email, hasPassword: false });

    const attempts = await Promise.all([accept(token, NEW_PASSWORD), accept(token, PASSWORD)]);
    expect(attempts.map(({ reply }) => reply.status).sort()).toEqual([204, 410]);
    const winner = attempts.find(({ reply }) => reply.status === 204);
    expect((await winner?.client.get('/auth/me'))?.body.user.email).toBe(email);
  });

  test('an invitation cannot replace the password of an existing account', async () => {
    const person = await a.addPerson('EMPLOYEE');
    const { token } = await invite(b, person.email);
    expect((await accept(token, NEW_PASSWORD)).reply.body.code).toBe('INVALID_CREDENTIALS');
    const { client, reply } = await accept(token, PASSWORD);
    expect(reply.status).toBe(204);
    expect((await client.get('/auth/me')).body.organization.id).toBe(b.tenantId);
  });

  test('an expired link and one replaced by a newer link do not work', async () => {
    const { admin, id, token } = await invite(a);
    const second = await admin.post(`/users/${id}/credential-link`);
    expect((await accept(token, NEW_PASSWORD)).reply.body.code).toBe('TOKEN_EXPIRED');

    const token2 = tokenOf(second.body.link);
    await server.app.get(PrismaService).credentialToken.update({
      where: { tokenHash: hashToken(token2) },
      data: { expiresAt: new Date() },
    });
    expect((await accept(token2, NEW_PASSWORD)).reply.status).toBe(410);
  });

  test('a password link closes every session', async () => {
    const person = await a.addPerson('EMPLOYEE');
    const session = await signIn(server, person.email);
    const admin = await signIn(server, a.admin.email);
    const { body } = await admin.post(`/users/${person.id}/credential-link`);
    expect((await accept(tokenOf(body.link), NEW_PASSWORD)).reply.status).toBe(204);
    expect((await session.get('/auth/me')).status).toBe(401);
    await signIn(server, person.email, NEW_PASSWORD);
  });

  test('an admin cannot take over the account of someone from another company', async () => {
    const person = await a.addPerson('EMPLOYEE');
    const adminA = await signIn(server, a.admin.email);
    const early = await adminA.post(`/users/${person.id}/credential-link`);

    // The person joins B: the link A already had must die too.
    const { token } = await invite(b, person.email);
    expect((await accept(token, PASSWORD)).reply.status).toBe(204);
    expect((await accept(tokenOf(early.body.link), NEW_PASSWORD)).reply.status).toBe(410);
    const later = await adminA.post(`/users/${person.id}/credential-link`);
    expect([later.status, later.body.code]).toEqual([409, 'ACCOUNT_SHARED']);

    // Also while disabled in B, which could enable them again.
    const adminB = await signIn(server, b.admin.email);
    await adminB.post(`/users/${person.id}/disable`);
    expect((await adminA.post(`/users/${person.id}/credential-link`)).status).toBe(409);
  });
});
