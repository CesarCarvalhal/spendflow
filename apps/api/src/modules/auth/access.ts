import { SetMetadata } from '@nestjs/common';
import type { Permission } from '@spendflow/shared';

export const ACCESS = 'access';
/** `anyOf` empty means any signed-in person. */
export type Access = { public: true } | { public: false; anyOf: readonly Permission[] };

const access = (value: Access) => SetMetadata(ACCESS, value);

/** Every route needs one of these three: AuthGuard rejects the ones without any. */
export const Public = () => access({ public: true });
export const Authenticated = () => access({ public: false, anyOf: [] });
export const RequirePermission = (...anyOf: [Permission, ...Permission[]]) =>
  access({ public: false, anyOf });
