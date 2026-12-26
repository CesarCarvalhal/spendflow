import { execFileSync } from 'node:child_process';

/** Integration tests run against real PostgreSQL, connected as the API role. */
export default function globalSetup(): void {
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ?? 'postgresql://spendflow_app:app@localhost:5432/spendflow_test';

  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    env: {
      ...process.env,
      MIGRATION_DATABASE_URL:
        process.env.TEST_MIGRATION_DATABASE_URL ??
        'postgresql://spendflow_owner:owner@localhost:5432/spendflow_test',
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}
