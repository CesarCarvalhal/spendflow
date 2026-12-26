import { Controller, Get, Module, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiPageResponse, type Page } from '../../common/pagination.js';
import { Authenticated } from '../auth/access.js';
import { CurrentUser, type Principal } from '../auth/principal.js';
import { RequestDetailDto, RequestsQuery, RequestSummaryDto } from './requests.dto.js';
import { RequestsService } from './requests.service.js';

@ApiTags('requests')
@Controller('requests')
@Authenticated()
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  @Get()
  @ApiPageResponse(RequestSummaryDto)
  list(
    @CurrentUser() user: Principal,
    @Query() query: RequestsQuery,
  ): Promise<Page<RequestSummaryDto>> {
    return this.requests.list(user, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: RequestDetailDto })
  get(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RequestDetailDto> {
    return this.requests.get(user, id);
  }
}

@Module({ controllers: [RequestsController], providers: [RequestsService] })
export class RequestsModule {}
