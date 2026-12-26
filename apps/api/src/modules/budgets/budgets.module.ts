import { Controller, Get, Module, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiPageResponse, type Page } from '../../common/pagination.js';
import { Authenticated } from '../auth/access.js';
import { CurrentUser, type Principal } from '../auth/principal.js';
import { BudgetDto, BudgetsQuery } from './budgets.dto.js';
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

  @Get(':id')
  @ApiOkResponse({ type: BudgetDto })
  get(@CurrentUser() user: Principal, @Param('id', ParseUUIDPipe) id: string): Promise<BudgetDto> {
    return this.budgets.get(user, id);
  }
}

@Module({
  controllers: [BudgetsController],
  providers: [BudgetsService],
  exports: [BudgetsService],
})
export class BudgetsModule {}
