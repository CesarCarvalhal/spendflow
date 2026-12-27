import type { Permission } from '@spendflow/shared';
import {
  ChartPie,
  FileText,
  LayoutDashboard,
  type LucideIcon,
  Receipt,
  Settings,
  ShoppingBag,
  Users,
} from 'lucide-react';

interface NavigationItem {
  to: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission;
}

const ITEMS: NavigationItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/requests', label: 'Solicitudes', icon: FileText },
  { to: '/purchases', label: 'Compras', icon: ShoppingBag },
  { to: '/expenses', label: 'Gastos', icon: Receipt },
  { to: '/budgets', label: 'Presupuestos', icon: ChartPie },
  { to: '/team', label: 'Equipo', icon: Users },
  { to: '/settings', label: 'Configuración', icon: Settings, permission: 'settings.manage' },
];

export const navigationFor = (permissions: readonly Permission[]): NavigationItem[] =>
  ITEMS.filter(({ permission }) => !permission || permissions.includes(permission));
