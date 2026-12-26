import { writeFile } from 'node:fs/promises';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp, createOpenApiDocument } from './app.js';

// Writes the contract that apps/web generates its types from. Needs no database.
const app = await NestFactory.create(AppModule, { logger: ['error'] });
configureApp(app);
await writeFile('openapi.json', `${JSON.stringify(createOpenApiDocument(app), null, 2)}\n`);
await app.close();
