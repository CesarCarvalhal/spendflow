import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Permission, Role } from '@spendflow/shared';
import type { HttpRequest } from '../../common/http.js';

/** Who is asking and in which company. Built from the session only, never from client data. */
export interface Principal {
  sessionId: string;
  tenantId: string;
  userId: string;
  role: Role;
  permissions: ReadonlySet<Permission>;
  requestId: string;
  isDemo: boolean;
}

export const CurrentUser = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const { principal } = context.switchToHttp().getRequest<HttpRequest>();
  if (!principal) throw new Error('@CurrentUser() needs a route that requires a session');
  return principal;
});
