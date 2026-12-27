import { writeFile } from 'node:fs/promises';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { configureApp, createOpenApiDocument } from './app.js';
import { DemoModule } from './modules/demo/demo.module.js';

// Writes the contract that apps/web generates its types from. Needs no database. It
// includes the demo, whose routes only exist with DEMO_MODE.
const app = await NestFactory.create<NestExpressApplication>(DemoModule, { logger: ['error'] });
configureApp(app);
await writeFile('openapi.json', `${JSON.stringify(createOpenApiDocument(app), null, 2)}\n`);
await app.close();
