import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiPageResponse, type Page, PageQuery } from '../../common/pagination.js';
import { Authenticated, RequirePermission } from '../auth/access.js';
import { CurrentUser, type Principal } from '../auth/principal.js';
import {
  BudgetBreakdownDto,
  BudgetCommitmentDto,
  BudgetDto,
  BudgetEntryDto,
  BudgetsOverviewDto,
  BudgetsQuery,
  CreateBudgetDto,
  OverviewQuery,
  UpdateBudgetDto,
} from './budgets.dto.js';
import { BudgetsService } from './budgets.service.js';

@ApiTags('budgets')
@Controller('budgets')
@Authenticated()
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

  @Get()
  @ApiPageResponse(BudgetDto)
  list(@CurrentUser() user: Principal, @Query() query: BudgetsQuery): Promise<Page<BudgetDto>> {
    return this.budgets.list(user, query);
  }

  @Post()
  @RequirePermission('budgets.manage')
  @ApiCreatedResponse({ type: BudgetDto })
  create(@CurrentUser() user: Principal, @Body() body: CreateBudgetDto): Promise<BudgetDto> {
    return this.budgets.create(user, body);
  }

  @Get('overview')
  @RequirePermission('finance.review', 'budgets.manage')
  @ApiOkResponse({ type: BudgetsOverviewDto })
  overview(
    @CurrentUser() user: Principal,
    @Query() { on }: OverviewQuery,
  ): Promise<BudgetsOverviewDto> {
    return this.budgets.overview(user, on);
  }

  @Get(':id')
  @ApiOkResponse({ type: BudgetDto })
  get(@CurrentUser() user: Principal, @Param('id', ParseUUIDPipe) id: string): Promise<BudgetDto> {
    return this.budgets.get(user, id);
  }

  @Patch(':id')
  @RequirePermission('budgets.manage')
  @ApiOkResponse({ type: BudgetDto })
  update(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateBudgetDto,
  ): Promise<BudgetDto> {
    return this.budgets.update(user, id, body);
  }

  @Delete(':id')
  @RequirePermission('budgets.manage')
  @HttpCode(204)
  @ApiNoContentResponse()
  remove(@CurrentUser() user: Principal, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.budgets.remove(user, id);
  }

  @Get(':id/entries')
  @ApiPageResponse(BudgetEntryDto)
  entries(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PageQuery,
  ): Promise<Page<BudgetEntryDto>> {
    return this.budgets.entries(user, id, query);
  }

  @Get(':id/breakdown')
  @ApiOkResponse({ type: BudgetBreakdownDto })
  breakdown(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BudgetBreakdownDto> {
    return this.budgets.breakdown(user, id);
  }

  @Get(':id/commitments')
  @ApiPageResponse(BudgetCommitmentDto)
  commitments(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PageQuery,
  ): Promise<Page<BudgetCommitmentDto>> {
    return this.budgets.commitments(user, id, query);
  }
}
