import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants.js';
import { DiscoveryModule, DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { createOpenApiDocument } from '../src/app.js';
import { ACCESS, type Access } from '../src/modules/auth/access.js';
import { Client, startApp, type TestApp } from './support.js';

let test_: TestApp;
beforeAll(async () => {
  test_ = await startApp();
});
afterAll(() => test_.app.close());

const PUBLIC = [
  'GET /api/v1/config',
  'POST /api/v1/auth/login',
  'POST /api/v1/auth/credential-tokens/verify',
  'POST /api/v1/auth/credential-tokens/accept',
];

test('every route declares who can use it', async () => {
  const module = await Test.createTestingModule({
    imports: [AppModule, DiscoveryModule],
  }).compile();
  const reflector = module.get(Reflector);
  const scanner = module.get(MetadataScanner);
  const routes = module
    .get(DiscoveryService)
    .getControllers()
    .flatMap(({ metatype, instance }) => {
      const prototype = Object.getPrototypeOf(instance) as Record<string, () => unknown>;
      return scanner.getAllMethodNames(prototype).flatMap((name) => {
        const handler = prototype[name];
        if (!handler || !metatype || Reflect.getMetadata(METHOD_METADATA, handler) === undefined) {
          return [];
        }
        const access = reflector.getAllAndOverride<Access | undefined>(ACCESS, [handler, metatype]);
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod;
        return [{ route: `${RequestMethod[method]} ${metatype.name}.${name}`, access }];
      });
    });
  await module.close();

  expect(routes.length).toBeGreaterThan(30);
  expect(routes.filter(({ access }) => !access)).toEqual([]);
});

test('without a session only the public routes answer', async () => {
  const { paths } = createOpenApiDocument(test_.app);
  const client = new Client(test_.url);
  const open: string[] = [];
  for (const [path, operations] of Object.entries(paths)) {
    for (const method of Object.keys(operations).map((name) => name.toUpperCase())) {
      const url = path.replace('/api/v1', '').replaceAll(/\{\w+\}/g, crypto.randomUUID());
      const { status, body } = await client.send(method, url, method === 'GET' ? undefined : {});
      if (status === 401 && body.code === 'UNAUTHENTICATED') continue;
      open.push(`${method} ${path}`);
    }
  }
  expect(open.sort()).toEqual([...PUBLIC].sort());
});

test('errors share one format and carry the id of the request', async () => {
  const client = new Client(test_.url);
  const missing = await client.get('/nothing-here');
  expect(missing.status).toBe(404);
  expect(missing.headers.get('content-type')).toContain('application/problem+json');
  expect(missing.body).toMatchObject({ status: 404, code: 'NOT_FOUND', errors: [] });
  expect(missing.body.requestId).toBe(missing.headers.get('x-request-id'));

  const invalid = await client.post('/auth/login', { email: 'nope', password: 'x', role: 'ADMIN' });
  expect(invalid.status).toBe(400);
  expect(invalid.body).toMatchObject({
    code: 'VALIDATION_ERROR',
    errors: expect.arrayContaining([
      { path: 'email', code: 'isEmail' },
      { path: 'role', code: 'whitelistValidation' },
    ]),
  });

  const huge = await client.post('/auth/login', { email: 'x'.repeat(200_000), password: 'x' });
  expect([huge.status, huge.body.code]).toEqual([400, 'VALIDATION_ERROR']);

  const malformed = await fetch(`${test_.url}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{',
  });
  expect(malformed.status).toBe(400);
});
