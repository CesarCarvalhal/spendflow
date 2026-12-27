import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ROLES } from '@spendflow/shared';
import { AppModule } from '../src/app.module.js';
import { Env, loadEnv } from '../src/config/env.js';
import { configureApp, createOpenApiDocument } from '../src/app.js';
import { Role } from '../src/generated/prisma/enums.js';

let app: INestApplication;
let url: string;

beforeAll(async () => {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication();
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
  const offline = module.createNestApplication({ logger: false });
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

test('the contract describes the API but not the health checks', () => {
  const paths = Object.keys(createOpenApiDocument(app).paths);
  expect(paths).toContain('/api/v1/auth/login');
  expect(paths.filter((path) => !path.startsWith('/api/v1/'))).toEqual([]);
});

test('roles match between the database and the shared package', () => {
  expect(Object.values(Role)).toEqual([...ROLES]);
});
