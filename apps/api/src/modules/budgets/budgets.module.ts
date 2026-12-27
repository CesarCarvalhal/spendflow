import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { BudgetLedgerService } from './budget-ledger.service.js';
import { BudgetsController } from './budgets.controller.js';
import { BudgetsService } from './budgets.service.js';

@Module({
  imports: [NotificationsModule],
  controllers: [BudgetsController],
  providers: [BudgetsService, BudgetLedgerService],
  exports: [BudgetsService, BudgetLedgerService],
})
export class BudgetsModule {}
