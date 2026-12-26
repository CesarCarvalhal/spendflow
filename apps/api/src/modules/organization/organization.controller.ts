import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../auth/access.js';
import { CurrentUser, type Principal } from '../auth/principal.js';
import { OrganizationDto, UpdateOrganizationDto } from './organization.dto.js';
import { OrganizationService } from './organization.service.js';

@ApiTags('organization')
@Controller('organization')
@RequirePermission('settings.manage')
export class OrganizationController {
  constructor(private readonly organization: OrganizationService) {}

  @Get()
  @ApiOkResponse({ type: OrganizationDto })
  get(@CurrentUser() user: Principal): Promise<OrganizationDto> {
    return this.organization.get(user);
  }

  @Patch()
  @ApiOkResponse({ type: OrganizationDto })
  update(
    @CurrentUser() user: Principal,
    @Body() body: UpdateOrganizationDto,
  ): Promise<OrganizationDto> {
    return this.organization.update(user, body);
  }
}
