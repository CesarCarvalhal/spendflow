import { tmpdir } from 'node:os';
import { join } from 'node:path';

const site = (name: string, webPort: number, apiPort: number, demoMode: boolean) => ({
  database: `spendflow_e2e_${name}`,
  url: `http://localhost:${webPort}`,
  webPort,
  apiPort,
  demoMode,
});
export const DEMO = site('demo', 5185, 3185, true);
export const COMPANY = site('company', 5186, 3186, false);

/** Databases of the local PostgreSQL, created by the migrations the first time. */
export const apiEnv = ({ database, url, apiPort, demoMode }: typeof DEMO) => ({
  NODE_ENV: 'production',
  API_PORT: String(apiPort),
  APP_URL: url,
  DEMO_MODE: String(demoMode),
  // Each test says it comes from its own address, so they do not share the rate limits.
  TRUST_PROXY: '1',
  UPLOADS_DIR: join(tmpdir(), database),
  DATABASE_URL: `postgresql://spendflow_app:app@localhost:5432/${database}`,
  MIGRATION_DATABASE_URL: `postgresql://spendflow_owner:owner@localhost:5432/${database}`,
});
