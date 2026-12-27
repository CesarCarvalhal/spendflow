import { Module } from '@nestjs/common';
import { BudgetsModule } from '../budgets/budgets.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { ApprovalsController } from './approvals.controller.js';
import { ApprovalsService } from './approvals.service.js';
import { AttachmentsService } from './attachments.service.js';
import { PurchasesService } from './purchases.service.js';
import { RequestWorkflowService } from './request-workflow.service.js';
import { RequestsController } from './requests.controller.js';
import { RequestsService } from './requests.service.js';
import { StorageService } from './storage.service.js';

@Module({
  imports: [BudgetsModule, NotificationsModule, SettingsModule],
  controllers: [RequestsController, ApprovalsController],
  providers: [
    RequestsService,
    RequestWorkflowService,
    ApprovalsService,
    PurchasesService,
    AttachmentsService,
    StorageService,
  ],
  exports: [StorageService],
})
export class RequestsModule {}
