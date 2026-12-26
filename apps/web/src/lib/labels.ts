import type { FieldType, GrantablePermission, Role } from '@spendflow/shared';
import type {
  AppNotification,
  BudgetEntryType,
  OrganizationUser,
  RequestStatus,
  RequestType,
  StepType,
} from './api/types';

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
  SPECIFIC_USER: 'Persona designada',
};

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  TEXT: 'Texto corto',
  TEXTAREA: 'Texto largo',
  NUMBER: 'Número',
  MONEY: 'Importe',
  DATE: 'Fecha',
  SELECT: 'Lista',
  MULTI_SELECT: 'Varias opciones',
  BOOLEAN: 'Casilla',
  FILE: 'Archivos',
};

export const ROLE_LABELS: Record<Role, string> = {
  EMPLOYEE: 'Empleado',
  MANAGER: 'Responsable',
  ADMIN: 'Administrador',
};

export const USER_STATUS_LABELS: Record<OrganizationUser['status'], string> = {
  ACTIVE: 'Activo',
  INVITED: 'Invitado',
  DISABLED: 'Desactivado',
};

export const GRANTED_LABELS: Record<GrantablePermission, string> = {
  'finance.review': 'Revisión financiera',
  'budgets.manage': 'Gestión de presupuestos',
};

export const NOTIFICATION_LABELS: Record<AppNotification['type'], string> = {
  APPROVAL_REQUESTED: 'Espera tu aprobación',
  REQUEST_RETURNED: 'Te la han devuelto',
  REQUEST_APPROVED: 'Solicitud aprobada',
  REQUEST_REJECTED: 'Solicitud rechazada',
  REQUEST_COMMENTED: 'Nuevo comentario',
  BUDGET_THRESHOLD_REACHED: 'Aviso de presupuesto',
};

export const ENTRY_LABELS: Record<BudgetEntryType, string> = {
  COMMIT: 'Compra comprometida',
  RELEASE: 'Compromiso liberado',
  CONSUME: 'Gasto consumido',
};

/** What the audit log talks about. */
export const ENTITY_LABELS: Record<string, string> = {
  request: 'Solicitudes',
  user: 'Usuarios',
  team: 'Equipos',
  budget: 'Presupuestos',
  form: 'Formularios',
  approval_rule: 'Reglas de aprobación',
  category: 'Categorías',
  organization: 'Empresa',
};

/** Read after the name of who did it. */
const ACTION_LABELS: Record<string, string> = {
  'request.created': 'creó la solicitud',
  'request.submitted': 'la envió a aprobación',
  'request.approved': 'la aprobó',
  'request.returned': 'la devolvió',
  'request.rejected': 'la rechazó',
  'request.cancelled': 'la canceló',
  'request.closed': 'cerró la compra',
  'request.commented': 'comentó',
  'user.invited': 'invitó a una persona',
  'user.joined': 'aceptó su invitación',
  'user.renamed': 'cambió el nombre de una persona',
  'user.role_changed': 'cambió el rol de una persona',
  'user.permissions_changed': 'cambió los permisos de una persona',
  'user.disabled': 'desactivó a una persona',
  'user.enabled': 'reactivó a una persona',
  'user.link_created': 'generó un enlace de acceso',
  'user.password_reset': 'cambió su contraseña',
  'team.created': 'creó un equipo',
  'team.renamed': 'cambió el nombre de un equipo',
  'team.archived': 'archivó un equipo',
  'team.unarchived': 'recuperó un equipo',
  'team.member_set': 'añadió o cambió a alguien de un equipo',
  'team.member_removed': 'quitó a alguien de un equipo',
  'category.created': 'creó una categoría',
  'category.renamed': 'cambió el nombre de una categoría',
  'category.archived': 'archivó una categoría',
  'category.unarchived': 'recuperó una categoría',
  'budget.created': 'creó un presupuesto',
  'budget.updated': 'cambió un presupuesto',
  'budget.deleted': 'borró un presupuesto',
  'form.created': 'creó un formulario',
  'form.updated': 'cambió los ajustes de un formulario',
  'form.published': 'publicó una versión de un formulario',
  'approval_rule.created': 'creó una regla de aprobación',
  'approval_rule.updated': 'cambió una regla de aprobación',
  'approval_rule.deleted': 'borró una regla de aprobación',
  'approval_rule.reordered': 'cambió el orden de las reglas de aprobación',
  'organization.updated': 'cambió los datos de la empresa',
};

/** An action without a label yet is shown as it is, never hidden. */
export const actionLabel = (action: string): string => ACTION_LABELS[action] ?? action;

/** The system acts on its own, for example when a purchase is closed. */
export const actorName = (actor: { name: string } | null): string => actor?.name ?? 'SpendFlow';
