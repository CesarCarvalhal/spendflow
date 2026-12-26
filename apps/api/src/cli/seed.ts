import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { Env } from '../config/env.js';
import { SAMPLE_PASSWORD, seedSampleData } from './sample-data.js';

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
try {
  // The password is public: these accounts must never exist outside a local database.
  if (app.get(Env).NODE_ENV === 'production')
    throw new Error('Sample data is only for development');
  const created = await seedSampleData(app, 'acme.example');
  console.log(
    created
      ? `Sample data ready. Sign in as ana, carlos, marta or laura@acme.example with "${SAMPLE_PASSWORD}".`
      : 'The sample data was already there: nothing changed.',
  );
} finally {
  await app.close();
}
