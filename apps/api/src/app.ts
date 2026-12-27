import { randomUUID } from 'node:crypto';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, getSchemaPath, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import type { ValidationError } from 'class-validator';
import cookieParser from 'cookie-parser';
import type { NextFunction, Response } from 'express';
import { AppError, type FieldError } from './common/errors.js';
import type { HttpRequest } from './common/http.js';
import { ProblemDto, ProblemFilter } from './common/problem.filter.js';
import { Env } from './config/env.js';
import { SESSION_COOKIE } from './modules/auth/session-cookie.js';

function toFieldErrors(errors: ValidationError[], parent = ''): FieldError[] {
  return errors.flatMap(({ property, constraints = {}, children = [] }) => {
    const path = `${parent}${property}`;
    const own = Object.keys(constraints).map((code) => ({ path, code }));
    return [...own, ...toFieldErrors(children, `${path}.`)];
  });
}

/** Settings shared by the server, the OpenAPI export and the tests. */
export function configureApp(app: NestExpressApplication): void {
  app.set('trust proxy', app.get(Env).TRUST_PROXY);
  app.disable('x-powered-by');
  app.setGlobalPrefix('api/v1', { exclude: ['health/live', 'health/ready'] });
  app.use((request: HttpRequest, response: Response, next: NextFunction) => {
    request.id = randomUUID();
    response.setHeader('X-Request-Id', request.id);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    // Company data must not stay in the disk of a shared computer.
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      exceptionFactory: (errors) =>
        new AppError('VALIDATION_ERROR', 'Some fields are not valid.', toFieldErrors(errors)),
    }),
  );
  app.useGlobalFilters(new ProblemFilter());
  app.enableShutdownHooks();
}

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('SpendFlow API')
    .setVersion('1')
    .addCookieAuth(SESSION_COOKIE)
    .addGlobalResponse({
      status: 'default',
      description: 'Any error',
      content: { 'application/problem+json': { schema: { $ref: getSchemaPath(ProblemDto) } } },
    })
    .build();
  return SwaggerModule.createDocument(app, config, { extraModels: [ProblemDto] });
}
