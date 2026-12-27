import { Injectable } from '@nestjs/common';
import type { CookieOptions, Response } from 'express';
import { Env } from '../../config/env.js';
import { SESSION_MAX_AGE_MS } from './sessions.service.js';

export const SESSION_COOKIE = 'spendflow_session';

@Injectable()
export class SessionCookie {
  private readonly options: CookieOptions;

  constructor(env: Env) {
    this.options = {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      path: '/',
    };
  }

  set(response: Response, token: string): void {
    response.cookie(SESSION_COOKIE, token, { ...this.options, maxAge: SESSION_MAX_AGE_MS });
  }

  clear(response: Response): void {
    response.clearCookie(SESSION_COOKIE, this.options);
  }
}
