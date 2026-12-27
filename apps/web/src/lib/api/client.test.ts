import { afterEach, expect, test, vi } from 'vitest';
import { api, hasCode } from './client';

const fetch = vi.fn<typeof globalThis.fetch>();
vi.stubGlobal('fetch', fetch);
afterEach(() => fetch.mockReset());

test('fills in the path and the query, without empty filters', async () => {
  fetch.mockImplementation(() => Promise.resolve(Response.json({ items: [], total: 0 })));
  await api('get', '/api/v1/requests', { query: { page: 2, search: 'a&b', type: undefined } });
  await api('get', '/api/v1/requests/{id}', { path: { id: 'x/y' } });
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    '/api/v1/requests?page=2&search=a%26b',
    '/api/v1/requests/x%2Fy',
  ]);
});

test('sends JSON, or the form as it is', async () => {
  fetch.mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
  await api('post', '/api/v1/auth/login', { body: { email: 'a@b.c', password: 'x' } });
  const form = new FormData();
  await api('post', '/api/v1/requests/{id}/attachments', { path: { id: '1' }, body: form });
  expect(fetch.mock.calls.map(([, init]) => init?.body)).toEqual([
    '{"email":"a@b.c","password":"x"}',
    form,
  ]);
});

test('fails with the code and the fields of the API', async () => {
  const problem = { code: 'VALIDATION_ERROR', errors: [{ path: 'title', code: 'isLength' }] };
  fetch.mockResolvedValue(Response.json(problem, { status: 400 }));
  await expect(api('get', '/api/v1/config', {})).rejects.toMatchObject({
    status: 400,
    code: 'VALIDATION_ERROR',
    fields: problem.errors,
  });
});

test('fails with only the status when something else answers', async () => {
  fetch.mockResolvedValue(new Response('Bad gateway', { status: 502 }));
  const error: unknown = await api('get', '/api/v1/config', {}).catch((e: unknown) => e);
  expect(error).toMatchObject({ status: 502, code: undefined });
  expect(hasCode(error, 'NOT_FOUND')).toBe(false);
});
