import type { GrantablePermission, Permission, Role } from '@spendflow/shared';

// Shapes from docs/API_SPEC.md. Replaced by the generated schema as each endpoint is built.

export type RequestType = 'PURCHASE' | 'EXPENSE';
export type RequestStatus =
  'DRAFT' | 'PENDING_APPROVAL' | 'RETURNED' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'CLOSED';
export type StepType = 'TEAM_MANAGER' | 'FINANCE' | 'SPECIFIC_USER';
export type StepStatus = 'WAITING' | 'ACTIVE' | 'APPROVED' | 'RETURNED' | 'REJECTED' | 'SKIPPED';
export type Decision = 'APPROVE' | 'REJECT' | 'RETURN';
export type RequestAction =
  'edit' | 'submit' | 'cancel' | 'approve' | 'reject' | 'return' | 'comment';

export interface Ref {
  id: string;
  name: string;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface Session {
  user: Ref & { email: string };
  role: Role;
  permissions: Permission[];
  organization: Ref & { currency: string };
  organizations: Ref[];
  teams: Ref[];
  demoMode: boolean;
}

export interface DemoUser extends Ref {
  description: string;
}

export interface RequestSummary {
  id: string;
  number: number;
  type: RequestType;
  status: RequestStatus;
  title: string;
  amountMinor: number | null;
  requester: Ref;
  team: Ref;
  category: Ref;
  supplier: string | null;
  spendDate: string | null;
  createdAt: string;
  currentStep: { type: StepType; assignee: Ref | null } | null;
}

export interface ApprovalStep {
  id: string;
  type: StepType;
  status: StepStatus;
  assignee: Ref | null;
  decidedBy: Ref | null;
  decidedAt: string | null;
}

interface Attachment {
  id: string;
  fileName: string;
  sizeBytes: number;
}

export type HistoryAction =
  'CREATED' | 'SUBMITTED' | 'APPROVED' | 'RETURNED' | 'REJECTED' | 'CANCELLED' | 'COMMENTED';

export interface HistoryEvent {
  id: string;
  action: HistoryAction;
  actor: Ref;
  at: string;
  comment: string | null;
}

type BudgetStatus = 'SUFFICIENT' | 'INSUFFICIENT' | 'MISSING';

export interface RequestDetail extends RequestSummary {
  description: string | null;
  purchase: { id: string; number: number; title: string } | null;
  steps: ApprovalStep[];
  attachments: Attachment[];
  history: HistoryEvent[];
  budget: { id: string | null; availableMinor: number; status: BudgetStatus } | null;
  allowedActions: RequestAction[];
}

export interface RequestFilters {
  type?: RequestType;
  status?: RequestStatus;
  teamId?: string;
  search?: string;
  mine?: boolean;
  page?: number;
  pageSize?: number;
}

export interface RequestInput {
  type: RequestType;
  title: string;
  description: string | null;
  supplier: string | null;
  categoryId: string;
  teamId: string;
  amountMinor: number | null;
  spendDate: string | null;
  purchaseId: string | null;
  attachments: { fileName: string; sizeBytes: number }[];
}

export interface Budget {
  id: string;
  name: string;
  team: Ref;
  startsOn: string;
  endsOn: string;
  amountMinor: number;
  committedMinor: number;
  consumedMinor: number;
  availableMinor: number;
  pendingMinor: number;
  consumedPercent: number;
}

export interface BudgetBreakdown {
  byMonth: { month: string; amountMinor: number }[];
  byCategory: { category: Ref; amountMinor: number }[];
  commitments: RequestSummary[];
}

interface TeamMember {
  user: Ref & { email: string };
  role: Role;
  isManager: boolean;
}

export interface Team extends Ref {
  members: TeamMember[];
}

export interface AppNotification {
  id: string;
  title: string;
  description: string;
  at: string;
  read: boolean;
  requestId: string;
}

export interface OrganizationUser extends Ref {
  email: string;
  role: Role;
  status: 'INVITED' | 'ACTIVE' | 'DISABLED';
  grantedPermissions: GrantablePermission[];
  teams: Ref[];
}

export interface FormSummary extends Ref {
  requestType: RequestType;
  isDefault: boolean;
  isActive: boolean;
  version: number;
  fieldCount: number;
  categories: Ref[];
}

export interface ApprovalRule extends Ref {
  isDefault: boolean;
  aboveAmountMinor: number | null;
  steps: { type: StepType; assignee: Ref | null }[];
}

export interface AuditEvent {
  id: string;
  at: string;
  actor: Ref;
  summary: string;
  fromStatus: RequestStatus | null;
  toStatus: RequestStatus | null;
}

export interface OrganizationSettings {
  name: string;
  currency: string;
  budgetAlertThresholds: number[];
}
