import { defineConfig } from 'prisma/config';

// Migrations use the owner role; the API never does. See docs/DATABASE.md.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    url:
      process.env.MIGRATION_DATABASE_URL ??
      'postgresql://spendflow_owner:owner@localhost:5432/spendflow',
  },
});
