import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiPageResponse, type Page } from '../../common/pagination.js';
import { RequirePermission } from '../auth/access.js';
import { CurrentUser, type Principal } from '../auth/principal.js';
import { ApprovalsQuery, RequestSummaryDto } from './requests.dto.js';
import { RequestsService } from './requests.service.js';

@ApiTags('requests')
@Controller('approvals')
@RequirePermission('requests.decide', 'finance.review')
export class ApprovalsController {
  constructor(private readonly requests: RequestsService) {}

  /** What the person can decide now, the oldest first. */
  @Get()
  @ApiPageResponse(RequestSummaryDto)
  list(
    @CurrentUser() user: Principal,
    @Query() query: ApprovalsQuery,
  ): Promise<Page<RequestSummaryDto>> {
    return this.requests.listDecidable(user, query);
  }
}
