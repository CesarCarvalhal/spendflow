import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Same origin as in production, so the session cookie works without CORS.
const proxy = { '/api': process.env.API_URL ?? 'http://localhost:3000' };

/** What Vercel adds to the pages, so the end-to-end tests find out if it breaks something. */
function readPageHeaders(): Record<string, string> {
  const file = new URL('../../vercel.json', import.meta.url);
  const { headers } = JSON.parse(readFileSync(file, 'utf8')) as {
    headers: { headers: { key: string; value: string }[] }[];
  };
  return Object.fromEntries((headers[0]?.headers ?? []).map(({ key, value }) => [key, value]));
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
  server: { port: 5175, strictPort: true, proxy },
  preview: { proxy, headers: readPageHeaders() },
});
