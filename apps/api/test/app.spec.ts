import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ROLES } from '@spendflow/shared';
import { AppModule } from '../src/app.module.js';
import { Env, loadEnv } from '../src/config/env.js';
import { configureApp, createOpenApiDocument } from '../src/app.js';
import { Role } from '../src/generated/prisma/enums.js';
import { startApp } from './support.js';

let app: NestExpressApplication;
let url: string;

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();
});
afterAll(() => app.close());

test('exposes the public configuration', async () => {
  const response = await fetch(`${url}/api/v1/config`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ demoMode: false, maxFiles: 10, maxFileMb: 10 });
});

test('is ready when the database answers', async () => {
  expect((await fetch(`${url}/health/live`)).status).toBe(200);
  expect((await fetch(`${url}/health/ready`)).status).toBe(200);
});

test('stays alive but not ready without a database', async () => {
  const env = loadEnv({ DATABASE_URL: 'postgresql://nobody:nothing@127.0.0.1:1/none' });
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Env)
    .useValue(env)
    .compile();
  const offline = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(offline);
  await offline.listen(0, '127.0.0.1');
  try {
    const offlineUrl = await offline.getUrl();
    expect((await fetch(`${offlineUrl}/health/live`)).status).toBe(200);
    expect((await fetch(`${offlineUrl}/health/ready`)).status).toBe(503);
  } finally {
    await offline.close();
  }
});

test('is not ready with a role that skips the isolation between companies', async () => {
  const owner = new URL(process.env.DATABASE_URL ?? '');
  owner.username = 'spendflow_owner';
  owner.password = 'owner';
  const wrong = await startApp({ env: { DATABASE_URL: owner.href } });
  try {
    expect((await fetch(`${wrong.url}/health/ready`)).status).toBe(503);
  } finally {
    await wrong.app.close();
  }
});

test('answers with safe headers and without naming the framework', async () => {
  const { headers } = await fetch(`${url}/api/v1/config`);
  expect(headers.get('x-powered-by')).toBeNull();
  expect(headers.get('x-content-type-options')).toBe('nosniff');
  expect(headers.get('cache-control')).toBe('no-store');
});

test('a body that is broken or too big is the mistake of the caller', async () => {
  const login = async (body: string) => {
    const headers = { 'content-type': 'application/json' };
    const response = await fetch(`${url}/api/v1/auth/login`, { method: 'POST', headers, body });
    return { status: response.status, code: ((await response.json()) as { code: string }).code };
  };
  expect(await login('{')).toEqual({ status: 400, code: 'VALIDATION_ERROR' });
  expect((await login(JSON.stringify({ email: 'x'.repeat(200_000) }))).status).toBe(413);
});

describe('rate limits', () => {
  const loginsUntilLimited = async (trustProxy: string, addressOf: (n: number) => string) => {
    const limited = await startApp({ rateLimit: true, env: { TRUST_PROXY: trustProxy } });
    try {
      for (let n = 0; n < 12; n++) {
        const { status } = await fetch(`${limited.url}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-forwarded-for': addressOf(n) },
          body: JSON.stringify({ email: 'nobody@example.test', password: 'wrong' }),
        });
        if (status === 429) return n;
      }
      return null;
    } finally {
      await limited.app.close();
    }
  };

  test('without a proxy, a made-up address does not help', async () => {
    expect(await loginsUntilLimited('0', (n) => `203.0.113.${n}`)).toBe(10);
  });

  test('behind a proxy, each visitor has their own limit', async () => {
    expect(await loginsUntilLimited('1', (n) => `203.0.113.${n}`)).toBeNull();
    // Only what the proxy adds counts: the start of the list is up to the caller.
    expect(await loginsUntilLimited('1', (n) => `198.51.100.${n}, 203.0.113.1`)).toBe(10);
  });
});

test('the contract describes the API but not the health checks', () => {
  const paths = Object.keys(createOpenApiDocument(app).paths);
  expect(paths).toContain('/api/v1/auth/login');
  expect(paths.filter((path) => !path.startsWith('/api/v1/'))).toEqual([]);
});

test('roles match between the database and the shared package', () => {
  expect(Object.values(Role)).toEqual([...ROLES]);
});
