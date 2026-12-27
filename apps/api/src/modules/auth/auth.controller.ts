import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Authenticated, Public } from './access.js';
import {
  AcceptTokenDto,
  ChangePasswordDto,
  CredentialTokenDto,
  LoginDto,
  SessionDto,
  SwitchOrganizationDto,
  VerifyTokenDto,
} from './auth.dto.js';
import { AuthService } from './auth.service.js';
import { CurrentUser, type Principal } from './principal.js';
import { SessionCookie } from './session-cookie.js';
import { SessionsService } from './sessions.service.js';

/** Slows down guessing passwords and links. */
const PASSWORD_LIMIT = { default: { ttl: 60_000, limit: 10 } };

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    private readonly cookie: SessionCookie,
  ) {}

  @Post('login')
  @Public()
  @Throttle(PASSWORD_LIMIT)
  @HttpCode(204)
  @ApiNoContentResponse()
  async login(
    @Body() { email, password }: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    this.cookie.set(response, await this.auth.login(email, password));
  }

  @Post('logout')
  @Authenticated()
  @HttpCode(204)
  @ApiNoContentResponse()
  async logout(
    @CurrentUser() user: Principal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.sessions.close(user.sessionId);
    this.cookie.clear(response);
  }

  @Get('me')
  @Authenticated()
  @ApiOkResponse({ type: SessionDto })
  me(@CurrentUser() user: Principal): Promise<SessionDto> {
    return this.auth.getSession(user);
  }

  @Post('switch-organization')
  @Authenticated()
  @HttpCode(204)
  @ApiNoContentResponse()
  async switchOrganization(
    @CurrentUser() user: Principal,
    @Body() { organizationId }: SwitchOrganizationDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    this.cookie.set(response, await this.auth.switchOrganization(user, organizationId));
  }

  @Post('change-password')
  @Authenticated()
  @Throttle(PASSWORD_LIMIT)
  @HttpCode(204)
  @ApiNoContentResponse()
  changePassword(@CurrentUser() user: Principal, @Body() body: ChangePasswordDto): Promise<void> {
    return this.auth.changePassword(user, body.currentPassword, body.newPassword);
  }

  @Post('credential-tokens/verify')
  @Public()
  @Throttle(PASSWORD_LIMIT)
  @HttpCode(200)
  @ApiOkResponse({ type: CredentialTokenDto })
  verifyToken(@Body() { token }: VerifyTokenDto): Promise<CredentialTokenDto> {
    return this.auth.verifyToken(token);
  }

  @Post('credential-tokens/accept')
  @Public()
  @Throttle(PASSWORD_LIMIT)
  @HttpCode(204)
  @ApiNoContentResponse()
  async acceptToken(
    @Body() { token, password }: AcceptTokenDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    this.cookie.set(response, await this.auth.acceptToken(token, password));
  }
}
