import { Module } from '@nestjs/common';
import { ApprovalRulesService } from './approval-rules.service.js';
import { CategoriesService } from './categories.service.js';
import { FormsService } from './forms.service.js';
import {
  ApprovalRulesController,
  CategoriesController,
  FormsController,
} from './settings.controller.js';

@Module({
  controllers: [CategoriesController, FormsController, ApprovalRulesController],
  providers: [CategoriesService, FormsService, ApprovalRulesService],
  exports: [FormsService],
})
export class SettingsModule {}
