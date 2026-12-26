import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiProperty } from '@nestjs/swagger';
import { Env } from './env.js';

export class PublicConfigDto {
  @ApiProperty()
  demoMode!: boolean;
}

@Controller('config')
export class ConfigController {
  constructor(private readonly env: Env) {}

  @Get()
  @ApiOkResponse({ type: PublicConfigDto })
  getConfig(): PublicConfigDto {
    return { demoMode: this.env.DEMO_MODE };
  }
}
