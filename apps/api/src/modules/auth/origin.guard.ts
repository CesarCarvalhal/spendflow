import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors.js';
import type { HttpRequest } from '../../common/http.js';
import { Env } from '../../config/env.js';

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

/** CSRF: browsers always send Origin with a cross-site write, so a foreign one is rejected. */
@Injectable()
export class OriginGuard implements CanActivate {
  private readonly allowed: string[];

  constructor(env: Env) {
    this.allowed = [new URL(env.APP_URL).origin];
    // Swagger, which is served by the API itself.
    if (env.NODE_ENV !== 'production') this.allowed.push(`http://localhost:${env.API_PORT}`);
  }

  canActivate(context: ExecutionContext): boolean {
    const { method, headers } = context.switchToHttp().getRequest<HttpRequest>();
    if (SAFE_METHODS.includes(method) || headers.origin === undefined) return true;
    if (this.allowed.includes(headers.origin)) return true;
    throw new AppError('FORBIDDEN', 'The request comes from another site.');
  }
}
