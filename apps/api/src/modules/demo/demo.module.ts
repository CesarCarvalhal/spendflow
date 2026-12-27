import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AppModule } from '../../app.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { OrganizationModule } from '../organization/organization.module.js';
import { RequestsModule } from '../requests/requests.module.js';
import { DemoController } from './demo.controller.js';
import { DemoDatabaseCheck } from './demo-database.check.js';
import { DemoCredentialsGuard } from './demo.guard.js';
import { DemoService } from './demo.service.js';

/** The whole application plus the demo. Only started when DEMO_MODE is on. */
@Module({
  imports: [AppModule, AuthModule, OrganizationModule, RequestsModule],
  controllers: [DemoController],
  providers: [
    DemoService,
    DemoDatabaseCheck,
    { provide: APP_GUARD, useClass: DemoCredentialsGuard },
  ],
})
export class DemoModule {}
