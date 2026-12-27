import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Post,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { Authenticated, Public } from '../auth/access.js';
import { CurrentUser, type Principal } from '../auth/principal.js';
import { SessionCookie } from '../auth/session-cookie.js';
import { DemoDto, SwitchDemoUserDto } from './demo.dto.js';
import { DemoService } from './demo.service.js';
import { createSamplePdf } from './sample-pdf.js';

/** Each one creates a whole company. */
const CREATION_LIMIT = { default: { ttl: 10 * 60_000, limit: 10 } };

const HOTEL_INVOICE = createSamplePdf([
  'Hotel Turia',
  'Factura de ejemplo, sin validez.',
  'Una noche en Valencia',
  'Total: 118,00 €',
]);

@ApiTags('demo')
@Controller('demo')
export class DemoController {
  constructor(
    private readonly demo: DemoService,
    private readonly cookie: SessionCookie,
  ) {}

  @Post('sessions')
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle(CREATION_LIMIT)
  @HttpCode(204)
  @ApiNoContentResponse()
  async start(@Res({ passthrough: true }) response: Response): Promise<void> {
    this.cookie.set(response, await this.demo.start());
  }

  @Get()
  @Authenticated()
  @ApiOkResponse({ type: DemoDto })
  get(@CurrentUser() user: Principal): Promise<DemoDto> {
    return this.demo.get(user);
  }

  @Post('switch-user')
  @Authenticated()
  @HttpCode(204)
  @ApiNoContentResponse()
  async switchUser(
    @CurrentUser() user: Principal,
    @Body() { userId }: SwitchDemoUserDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    this.cookie.set(response, await this.demo.switchUser(user, userId));
  }

  @Post('reset')
  @Authenticated()
  @UseGuards(ThrottlerGuard)
  @Throttle(CREATION_LIMIT)
  @HttpCode(204)
  @ApiNoContentResponse()
  async reset(
    @CurrentUser() user: Principal,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    this.cookie.set(response, await this.demo.reset(user));
  }

  /** What the returned expense is missing, for visitors without a PDF at hand. */
  @Get('sample-invoice')
  @Authenticated()
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiProduces('application/pdf')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  getSampleInvoice(): StreamableFile {
    return new StreamableFile(HOTEL_INVOICE, {
      type: 'application/pdf',
      disposition: 'attachment; filename="factura-hotel.pdf"',
      length: HOTEL_INVOICE.length,
    });
  }
}
