import type { Request } from 'express';
import type { Principal } from '../modules/auth/principal.js';

export interface HttpRequest extends Request {
  /** Identifies the request in logs, errors and audit events. Never taken from the client. */
  id: string;
  /** Set by AuthGuard. */
  principal?: Principal;
}
