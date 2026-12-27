import type { components, operations } from './schema';

// Short names for the generated schemas, so components do not depend on its shape.
type Schemas = components['schemas'];

export type Session = Schemas['SessionDto'];

export type RequestType = Schemas['RequestType'];
export type Demo = Schemas['DemoDto'];
export type RequestStatus = Schemas['RequestStatus'];
export type RequestSummary = Schemas['RequestSummaryDto'];
export type RequestDetail = Schemas['RequestDetailDto'];
export type RequestInput = Schemas['CreateRequestDto'];
export type RequestFilters = NonNullable<
  operations['RequestsController_list']['parameters']['query']
>;
export type ApprovalFilters = NonNullable<
  operations['ApprovalsController_list']['parameters']['query']
>;
export type Decision = Schemas['Decision'];
export type StepType = Schemas['StepType'];
export type StepStatus = Schemas['StepStatus'];
export type ApprovalStep = Schemas['RequestStepDto'];
export type Attachment = Schemas['RequestAttachmentDto'];

export type Budget = Schemas['BudgetDto'];
export type BudgetTotals = Omit<Schemas['BudgetsOverviewDto'], 'on' | 'budgets'>;
export type BudgetBreakdown = Schemas['BudgetBreakdownDto'];
export type BudgetEntryType = Schemas['BudgetEntryType'];
export type Team = Schemas['TeamDto'];
export type Category = Schemas['CategoryDto'];
export type BudgetInput = Schemas['CreateBudgetDto'];
export type FormSummary = Schemas['FormDto'];
export type FormVersion = Schemas['FormVersionDto'];
export type ApprovalRule = Schemas['ApprovalRuleDto'];
export type ApprovalRuleInput = Schemas['SaveApprovalRuleDto'];
export type AuditFilters = NonNullable<operations['AuditController_list']['parameters']['query']>;
export type OrganizationSettings = Schemas['OrganizationDto'];
export type OrganizationUser = Schemas['UserDto'];
export type AppNotification = Schemas['NotificationDto'];
