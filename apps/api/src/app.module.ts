import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BudgetsModule } from './modules/budgets/budgets.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { OrganizationModule } from './modules/organization/organization.module.js';
import { RequestsModule } from './modules/requests/requests.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    AuditModule,
    AuthModule,
    OrganizationModule,
    SettingsModule,
    RequestsModule,
    BudgetsModule,
    NotificationsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
