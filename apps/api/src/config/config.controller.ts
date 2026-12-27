import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiProperty } from '@nestjs/swagger';
import { Public } from '../modules/auth/access.js';
import { attachmentLimits, Env } from './env.js';

export class PublicConfigDto {
  @ApiProperty()
  demoMode!: boolean;

  @ApiProperty({ description: 'Attachments per request.' })
  maxFiles!: number;

  @ApiProperty()
  maxFileMb!: number;
}

@Controller('config')
@Public()
export class ConfigController {
  constructor(private readonly env: Env) {}

  @Get()
  @ApiOkResponse({ type: PublicConfigDto })
  getConfig(): PublicConfigDto {
    return { demoMode: this.env.DEMO_MODE, ...attachmentLimits(this.env) };
  }
}
