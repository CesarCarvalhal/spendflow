import { Controller, Get, Global, Module, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiPageResponse, type Page } from '../../common/pagination.js';
import { RequirePermission } from '../auth/access.js';
import { CurrentUser, type Principal } from '../auth/principal.js';
import { AuditEventDto, AuditQuery } from './audit.dto.js';
import { AuditService } from './audit.service.js';

@ApiTags('audit')
@Controller('audit-events')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @RequirePermission('audit.read')
  @ApiPageResponse(AuditEventDto)
  list(@CurrentUser() user: Principal, @Query() query: AuditQuery): Promise<Page<AuditEventDto>> {
    return this.audit.list(user, query);
  }
}

@Global()
@Module({ controllers: [AuditController], providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
