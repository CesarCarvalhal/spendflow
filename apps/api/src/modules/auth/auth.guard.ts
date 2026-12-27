import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppError } from '../../common/errors.js';
import type { HttpRequest } from '../../common/http.js';
import { ACCESS, type Access } from './access.js';
import { SESSION_COOKIE } from './session-cookie.js';
import { SessionsService } from './sessions.service.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const access = this.reflector.getAllAndOverride<Access | undefined>(ACCESS, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!access) throw new Error('The route does not declare who can use it');
    if (access.public) return true;

    const request = context.switchToHttp().getRequest<HttpRequest>();
    const cookies = request.cookies as Record<string, unknown>;
    const token = cookies[SESSION_COOKIE];
    const principal =
      typeof token === 'string' ? await this.sessions.resolve(token, request.id) : null;
    if (!principal) throw new AppError('UNAUTHENTICATED', 'Sign in to continue.');
    request.principal = principal;

    const { anyOf } = access;
    if (anyOf.length > 0 && !anyOf.some((permission) => principal.permissions.has(permission))) {
      throw new AppError('FORBIDDEN', 'You are not allowed to do this.');
    }
    return true;
  }
}
