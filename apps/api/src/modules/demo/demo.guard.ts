import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { AppError } from '../../common/errors.js';
import { AuthController } from '../auth/auth.controller.js';

const CLOSED: string[] = [
  'login',
  'changePassword',
  'verifyToken',
  'acceptToken',
] satisfies (keyof AuthController)[];

/** Nobody has a password in a demo, and nobody can get one with an invitation. */
@Injectable()
export class DemoCredentialsGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (context.getClass() === AuthController && CLOSED.includes(context.getHandler().name)) {
      throw new AppError('NOT_IN_DEMO', 'The demo has no passwords.');
    }
    return true;
  }
}
