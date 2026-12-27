import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { GrantablePermission, Role } from '@spendflow/shared';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.js';
import { Env, loadEnv } from '../src/config/env.js';
import { TenantDb } from '../src/database/tenant-db.js';
import { AccountsService } from '../src/modules/auth/accounts.service.js';
import { hashPassword } from '../src/modules/auth/secrets.js';
import { DemoDatabaseCheck } from '../src/modules/demo/demo-database.check.js';
import { DemoModule } from '../src/modules/demo/demo.module.js';
import { OrganizationService } from '../src/modules/organization/organization.service.js';

export const PASSWORD = 'a-long-test-password';
const passwordHash = hashPassword(PASSWORD);

export interface TestApp {
  app: NestExpressApplication;
  url: string;
  db: TenantDb;
}

interface StartOptions {
  rateLimit?: boolean;
  demo?: boolean;
  env?: NodeJS.ProcessEnv;
  /** The test database is full of real companies, so the demo would refuse to start. */
  checkDatabase?: boolean;
}

/** The real application on a free port. Rate limits are off unless the test is about them. */
export async function startApp({
  rateLimit = false,
  demo = false,
  env = {},
  checkDatabase = false,
}: StartOptions = {}): Promise<TestApp> {
  const builder = Test.createTestingModule({ imports: [demo ? DemoModule : AppModule] });
  builder
    .overrideProvider(Env)
    .useValue(loadEnv({ ...process.env, DEMO_MODE: String(demo), ...env }));
  if (demo && !checkDatabase) builder.overrideProvider(DemoDatabaseCheck).useValue({});
  if (!rateLimit) builder.overrideProvider(ThrottlerGuard).useValue({ canActivate: () => true });
  const app = (await builder.compile()).createNestApplication<NestExpressApplication>();
  configureApp(app);
  try {
    await app.listen(0, '127.0.0.1');
  } catch (error) {
    await app.close();
    throw error;
  }
  return { app, url: await app.getUrl(), db: app.get(TenantDb) };
}

export interface Reply {
  status: number;
  body: any;
  headers: Headers;
}

async function toReply(response: Response): Promise<Reply> {
  const text = await response.text();
  const isJson = response.headers.get('content-type')?.includes('json');
  return {
    status: response.status,
    body: text && isJson ? JSON.parse(text) : text || undefined,
    headers: response.headers,
  };
}

/** A browser with its own cookie. */
export class Client {
  cookie = '';

  constructor(private readonly url: string) {}

  async send(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Reply> {
    const response = await this.fetch(path, {
      method,
      headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const [setCookie] = response.headers.getSetCookie();
    if (setCookie) this.cookie = setCookie.split(';')[0] ?? '';
    return toReply(response);
  }

  async upload(path: string, form: FormData): Promise<Reply> {
    return toReply(await this.fetch(path, { method: 'POST', body: form }));
  }

  download = (path: string) => this.fetch(path);

  private fetch(path: string, init: RequestInit = {}): Promise<Response> {
    return fetch(`${this.url}/api/v1${path}`, {
      ...init,
      headers: { ...(this.cookie && { cookie: this.cookie }), ...(init.headers as object) },
    });
  }

  get = (path: string) => this.send('GET', path);
  post = (path: string, body?: unknown) => this.send('POST', path, body);
  patch = (path: string, body: unknown) => this.send('PATCH', path, body);
  put = (path: string, body: unknown) => this.send('PUT', path, body);
  delete = (path: string) => this.send('DELETE', path);
}

export async function signIn({ url }: TestApp, email: string, password = PASSWORD) {
  const client = new Client(url);
  const { status } = await client.post('/auth/login', { email, password });
  if (status !== 204) throw new Error(`Could not sign in as ${email}: ${status}`);
  return client;
}

export interface Member {
  id: string;
  email: string;
}

/** A company with one active admin. People added later can sign in with PASSWORD. */
export async function createCompany({ app, db }: TestApp) {
  const tenantId = randomUUID();
  const email = `admin-${randomUUID()}@example.test`;
  const hash = await passwordHash;
  const accounts = app.get(AccountsService);

  const activate = (userId: string) =>
    db.run(tenantId, async (tx) => {
      await tx.user.updateMany({
        where: { id: userId, passwordHash: null },
        data: { passwordHash: hash },
      });
      await tx.membership.update({
        where: { tenantId_userId: { tenantId, userId } },
        data: { status: 'ACTIVE', lastAccessAt: new Date() },
      });
    });

  const adminId = await db.run(tenantId, (tx) =>
    app.get(OrganizationService).create(tx, {
      id: tenantId,
      name: `Company ${tenantId.slice(0, 8)}`,
      currency: 'EUR',
      admin: { name: 'Admin', email },
    }),
  );
  await activate(adminId);

  async function addPerson(
    role: Role,
    options: { granted?: GrantablePermission[]; email?: string } = {},
  ): Promise<Member> {
    const email = options.email ?? `${role.toLowerCase()}-${randomUUID()}@example.test`;
    const id = await db.run(tenantId, async (tx) => {
      const userId = await accounts.findOrCreate(tx, email);
      await tx.membership.create({ data: { tenantId, userId, email, name: role, role } });
      await tx.userPermission.createMany({
        data: (options.granted ?? []).map((permission) => ({
          tenantId,
          userId,
          permission,
          grantedById: adminId,
        })),
      });
      return userId;
    });
    await activate(id);
    return { id, email };
  }

  async function addTeam(members: Record<string, boolean> = {}): Promise<string> {
    return db.run(tenantId, async (tx) => {
      const team = await tx.team.create({ data: { tenantId, name: `Team ${randomUUID()}` } });
      await tx.teamMember.createMany({
        data: Object.entries(members).map(([userId, isManager]) => ({
          tenantId,
          teamId: team.id,
          userId,
          isManager,
        })),
      });
      return team.id;
    });
  }

  return { tenantId, admin: { id: adminId, email } satisfies Member, addPerson, addTeam };
}
export type Company = Awaited<ReturnType<typeof createCompany>>;
