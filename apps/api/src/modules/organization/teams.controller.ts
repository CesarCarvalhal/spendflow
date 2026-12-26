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
  Put,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { ApiPageResponse, type Page } from '../../common/pagination.js';
import { Authenticated, RequirePermission } from '../auth/access.js';
import { CurrentUser, type Principal } from '../auth/principal.js';
import { SetTeamMemberDto, TeamDto, TeamNameDto, TeamsQuery } from './teams.dto.js';
import { TeamsService } from './teams.service.js';

@ApiTags('teams')
@Controller('teams')
@RequirePermission('org.manage')
export class TeamsController {
  constructor(private readonly teams: TeamsService) {}

  @Get()
  @Authenticated()
  @ApiPageResponse(TeamDto)
  list(@CurrentUser() user: Principal, @Query() query: TeamsQuery): Promise<Page<TeamDto>> {
    return this.teams.list(user, query);
  }

  @Get(':id')
  @Authenticated()
  @ApiOkResponse({ type: TeamDto })
  get(@CurrentUser() user: Principal, @Param('id', ParseUUIDPipe) id: string): Promise<TeamDto> {
    return this.teams.get(user, id);
  }

  @Post()
  @ApiCreatedResponse({ type: TeamDto })
  create(@CurrentUser() user: Principal, @Body() { name }: TeamNameDto): Promise<TeamDto> {
    return this.teams.create(user, name);
  }

  @Patch(':id')
  @ApiOkResponse({ type: TeamDto })
  rename(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { name }: TeamNameDto,
  ): Promise<TeamDto> {
    return this.teams.rename(user, id, name);
  }

  @Post(':id/archive')
  @HttpCode(200)
  @ApiOkResponse({ type: TeamDto })
  archive(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TeamDto> {
    return this.teams.setArchived(user, id, true);
  }

  @Post(':id/unarchive')
  @HttpCode(200)
  @ApiOkResponse({ type: TeamDto })
  unarchive(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TeamDto> {
    return this.teams.setArchived(user, id, false);
  }

  @Put(':id/members/:userId')
  @ApiOkResponse({ type: TeamDto })
  setMember(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() { isManager }: SetTeamMemberDto,
  ): Promise<TeamDto> {
    return this.teams.setMember(user, id, userId, isManager);
  }

  @Delete(':id/members/:userId')
  @ApiOkResponse({ type: TeamDto })
  removeMember(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<TeamDto> {
    return this.teams.removeMember(user, id, userId);
  }
}
