import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { configureApp, createOpenApiDocument } from './app.js';
import { Env, loadEnv } from './config/env.js';
import { DemoModule } from './modules/demo/demo.module.js';

const app = await NestFactory.create<NestExpressApplication>(
  loadEnv(process.env).DEMO_MODE ? DemoModule : AppModule,
  { logger: new ConsoleLogger({ json: process.env.NODE_ENV === 'production' }) },
);
configureApp(app);

const env = app.get(Env);
// The demo shows its API too: nothing in it is private.
if (env.NODE_ENV !== 'production' || env.DEMO_MODE) {
  SwaggerModule.setup('api/docs', app, createOpenApiDocument(app));
}
await app.listen(env.API_PORT);
