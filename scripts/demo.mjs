import { execSync } from 'node:child_process';
import process from 'node:process';

// Runs the demo locally. It needs its own database: the API refuses to mix demos with companies.
const url = (user) => `postgresql://${user}@localhost:5432/spendflow_demo`;
const env = {
  ...process.env,
  DEMO_MODE: 'true',
  DATABASE_URL: url('spendflow_app:app'),
  MIGRATION_DATABASE_URL: url('spendflow_owner:owner'),
};
// Creates the database the first time.
execSync('pnpm db:migrate', { env, stdio: 'inherit' });
execSync('pnpm dev', { env, stdio: 'inherit' });
