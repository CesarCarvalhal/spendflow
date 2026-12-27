import { defineConfig, devices } from '@playwright/test';
import { apiEnv, COMPANY, DEMO } from './environment.js';

/** The real thing: production builds of both apps, each API with its own PostgreSQL database. */
const servers = [DEMO, COMPANY].flatMap((site) => [
  {
    command: 'pnpm db:migrate && node dist/main.js',
    cwd: '../apps/api',
    url: `http://localhost:${site.apiPort}/health/ready`,
    env: apiEnv(site),
  },
  {
    command: `pnpm exec vite preview --port ${site.webPort} --strictPort --bypass-lock`,
    cwd: '../apps/web',
    url: site.url,
    env: { API_URL: `http://localhost:${site.apiPort}` },
  },
]);

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: 4,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { locale: 'es-ES', timezoneId: 'Europe/Madrid', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'desktop',
      testIgnore: 'company.spec.ts',
      use: { ...devices['Desktop Chrome'], baseURL: DEMO.url },
    },
    {
      name: 'mobile',
      testMatch: ['guide.spec.ts', 'pages.spec.ts'],
      use: { ...devices['Pixel 7'], baseURL: DEMO.url },
    },
    {
      name: 'company',
      testMatch: 'company.spec.ts',
      use: { ...devices['Desktop Chrome'], baseURL: COMPANY.url },
    },
  ],
  webServer: servers,
});
