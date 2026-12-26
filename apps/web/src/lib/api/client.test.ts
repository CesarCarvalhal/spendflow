import { afterEach, expect, test, vi } from 'vitest';
import { apiGet } from './client';

afterEach(() => vi.unstubAllGlobals());

test('returns the typed body', async () => {
  vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ demoMode: true })));
  const config = await apiGet('/api/v1/config');
  expect(config.demoMode).toBe(true);
});

test('fails with the status when the API answers with an error', async () => {
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status: 503 })));
  await expect(apiGet('/api/v1/config')).rejects.toMatchObject({ status: 503 });
});
