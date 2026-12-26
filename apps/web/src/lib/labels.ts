import type { GrantablePermission, Role } from '@spendflow/shared';
import type { HistoryAction, RequestStatus, RequestType, StepType } from './api/types';

export const STATUS_LABELS: Record<RequestStatus, string> = {
  DRAFT: 'Borrador',
  PENDING_APPROVAL: 'Pendiente',
  RETURNED: 'Devuelta',
  APPROVED: 'Aprobada',
  REJECTED: 'Rechazada',
  CANCELLED: 'Cancelada',
  CLOSED: 'Cerrada',
};

export const TYPE_LABELS: Record<RequestType, string> = { PURCHASE: 'Compra', EXPENSE: 'Gasto' };

export const STEP_LABELS: Record<StepType, string> = {
  TEAM_MANAGER: 'Responsable',
  FINANCE: 'Finanzas',
  SPECIFIC_USER: 'Dirección',
};

export const ROLE_LABELS: Record<Role, string> = {
  EMPLOYEE: 'Empleado',
  MANAGER: 'Responsable',
  ADMIN: 'Administrador',
};

export const GRANTED_LABELS: Record<GrantablePermission, string> = {
  'finance.review': 'Revisión financiera',
  'budgets.manage': 'Gestión de presupuestos',
};

export const HISTORY_LABELS: Record<HistoryAction, string> = {
  CREATED: 'creó la solicitud',
  SUBMITTED: 'la envió a aprobación',
  APPROVED: 'la aprobó',
  RETURNED: 'la devolvió',
  REJECTED: 'la rechazó',
  CANCELLED: 'la canceló',
  COMMENTED: 'comentó',
};
