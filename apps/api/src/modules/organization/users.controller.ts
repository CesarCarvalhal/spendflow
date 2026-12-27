import {
  Body,
  Controller,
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
import { RequirePermission } from '../auth/access.js';
import { CurrentUser, type Principal } from '../auth/principal.js';
import {
  CredentialLinkDto,
  InvitedUserDto,
  InviteUserDto,
  SetPermissionsDto,
  UpdateUserDto,
  UserDto,
  UsersQuery,
} from './users.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@Controller('users')
@RequirePermission('org.manage')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiPageResponse(UserDto)
  list(@CurrentUser() user: Principal, @Query() query: UsersQuery): Promise<Page<UserDto>> {
    return this.users.list(user, query);
  }

  @Post()
  @ApiCreatedResponse({ type: InvitedUserDto })
  invite(@CurrentUser() user: Principal, @Body() body: InviteUserDto): Promise<InvitedUserDto> {
    return this.users.invite(user, body);
  }

  @Get(':id')
  @ApiOkResponse({ type: UserDto })
  get(@CurrentUser() user: Principal, @Param('id', ParseUUIDPipe) id: string): Promise<UserDto> {
    return this.users.get(user, id);
  }

  @Patch(':id')
  @ApiOkResponse({ type: UserDto })
  update(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUserDto,
  ): Promise<UserDto> {
    return this.users.update(user, id, body);
  }

  @Put(':id/permissions')
  @ApiOkResponse({ type: UserDto })
  setPermissions(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { permissions }: SetPermissionsDto,
  ): Promise<UserDto> {
    return this.users.setPermissions(user, id, permissions);
  }

  @Post(':id/credential-link')
  @ApiCreatedResponse({ type: CredentialLinkDto })
  async createCredentialLink(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CredentialLinkDto> {
    return { link: await this.users.createCredentialLink(user, id) };
  }

  @Post(':id/disable')
  @HttpCode(200)
  @ApiOkResponse({ type: UserDto })
  disable(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UserDto> {
    return this.users.disable(user, id);
  }

  @Post(':id/enable')
  @HttpCode(200)
  @ApiOkResponse({ type: UserDto })
  enable(@CurrentUser() user: Principal, @Param('id', ParseUUIDPipe) id: string): Promise<UserDto> {
    return this.users.enable(user, id);
  }
}
