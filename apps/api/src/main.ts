import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { configureApp, createOpenApiDocument } from './app.js';
import { Env, loadEnv } from './config/env.js';
import { DemoModule } from './modules/demo/demo.module.js';

const app = await NestFactory.create(loadEnv(process.env).DEMO_MODE ? DemoModule : AppModule, {
  logger: new ConsoleLogger({ json: process.env.NODE_ENV === 'production' }),
});
configureApp(app);

const env = app.get(Env);
if (env.NODE_ENV !== 'production') {
  SwaggerModule.setup('api/docs', app, createOpenApiDocument(app));
}
await app.listen(env.API_PORT);
