import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiPageResponse, type Page, PageQuery } from '../../common/pagination.js';
import { Authenticated, RequirePermission } from '../auth/access.js';
import { CurrentUser, type Principal } from '../auth/principal.js';
import { ApprovalRulesService } from './approval-rules.service.js';
import { CategoriesService } from './categories.service.js';
import { FormsService } from './forms.service.js';
import {
  ApprovalRuleDto,
  CategoriesQuery,
  CategoryDto,
  CategoryNameDto,
  FormDto,
  FormsQuery,
  FormVersionDto,
  ResolveFormQuery,
} from './settings.dto.js';

@ApiTags('categories')
@Controller('categories')
@RequirePermission('settings.manage')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @Authenticated()
  @ApiPageResponse(CategoryDto)
  list(
    @CurrentUser() user: Principal,
    @Query() query: CategoriesQuery,
  ): Promise<Page<CategoryDto>> {
    return this.categories.list(user, query);
  }

  @Post()
  @ApiCreatedResponse({ type: CategoryDto })
  create(@CurrentUser() user: Principal, @Body() { name }: CategoryNameDto): Promise<CategoryDto> {
    return this.categories.create(user, name);
  }

  @Patch(':id')
  @ApiOkResponse({ type: CategoryDto })
  rename(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { name }: CategoryNameDto,
  ): Promise<CategoryDto> {
    return this.categories.rename(user, id, name);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @ApiOkResponse({ type: CategoryDto })
  archive(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CategoryDto> {
    return this.categories.setArchived(user, id, true);
  }

  @Post(':id/unarchive')
  @HttpCode(200)
  @ApiOkResponse({ type: CategoryDto })
  unarchive(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CategoryDto> {
    return this.categories.setArchived(user, id, false);
  }
}

@ApiTags('forms')
@Controller('forms')
@RequirePermission('settings.manage')
export class FormsController {
  constructor(private readonly forms: FormsService) {}

  @Get()
  @ApiPageResponse(FormDto)
  list(@CurrentUser() user: Principal, @Query() query: FormsQuery): Promise<Page<FormDto>> {
    return this.forms.list(user, query);
  }

  @Get('resolve')
  @Authenticated()
  @ApiOkResponse({ type: FormVersionDto })
  resolve(
    @CurrentUser() user: Principal,
    @Query() query: ResolveFormQuery,
  ): Promise<FormVersionDto> {
    return this.forms.resolve(user, query);
  }

  @Get(':id/versions')
  @ApiPageResponse(FormVersionDto)
  listVersions(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PageQuery,
  ): Promise<Page<FormVersionDto>> {
    return this.forms.listVersions(user, id, query);
  }
}

@ApiTags('approval-rules')
@Controller('approval-rules')
@RequirePermission('settings.manage')
export class ApprovalRulesController {
  constructor(private readonly rules: ApprovalRulesService) {}

  @Get()
  @ApiPageResponse(ApprovalRuleDto)
  list(@CurrentUser() user: Principal, @Query() query: PageQuery): Promise<Page<ApprovalRuleDto>> {
    return this.rules.list(user, query);
  }
}
