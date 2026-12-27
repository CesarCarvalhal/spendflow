import { loadEnv } from './env.js';

const DATABASE_URL = 'postgresql://user:secret@db:5432/spendflow';

test('demo mode is off by default', () => {
  expect(loadEnv({}).DEMO_MODE).toBe(false);
  expect(loadEnv({ DEMO_MODE: 'true' }).DEMO_MODE).toBe(true);
});

test('production has no defaults for its own addresses', () => {
  const APP_URL = 'https://app.example.com';
  const UPLOADS_DIR = '/data/uploads';
  expect(() => loadEnv({ NODE_ENV: 'production' })).toThrow('DATABASE_URL, APP_URL, UPLOADS_DIR');
  expect(loadEnv({ NODE_ENV: 'production', DATABASE_URL, APP_URL, UPLOADS_DIR })).toMatchObject({
    DATABASE_URL,
    APP_URL,
  });
});

test('accepts managed database URLs', () => {
  const url = 'postgresql://app:p%40ss@db-1.internal.example.com:6543/app?sslmode=require';
  expect(loadEnv({ DATABASE_URL: url }).DATABASE_URL).toBe(url);
});

test('invalid values are rejected without printing them', () => {
  expect(() => loadEnv({ DEMO_MODE: 'yes', DATABASE_URL: 'mysql://user:secret@db/x' })).toThrow(
    /^Invalid environment variables: DATABASE_URL, DEMO_MODE$/,
  );
});
