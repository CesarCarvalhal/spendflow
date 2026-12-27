import { Controller, Get, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { TenantDb } from '../database/tenant-db.js';
import { Public } from '../modules/auth/access.js';

@ApiExcludeController()
@Controller('health')
@Public()
@SkipThrottle()
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly db: TenantDb) {}

  @Get('live')
  live(): { status: string } {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(): Promise<{ status: string }> {
    try {
      await this.db.check();
    } catch (error) {
      this.logger.error('The database is not ready', error);
      throw new ServiceUnavailableException();
    }
    return { status: 'ok' };
  }
}
