import { NavLink, Outlet } from 'react-router';
import { PageHeader } from '@/components/shared/page-header';
import { cn } from '@/lib/utils';

const SECTIONS = [
  { to: '/settings', label: 'General' },
  { to: '/settings/users', label: 'Usuarios' },
  { to: '/settings/categories', label: 'Categorías' },
  { to: '/settings/forms', label: 'Formularios' },
  { to: '/settings/approval-rules', label: 'Reglas de aprobación' },
  { to: '/settings/audit', label: 'Auditoría' },
];

export function SettingsLayout() {
  return (
    <>
      <PageHeader title="Configuración" description="Cómo trabaja tu empresa con SpendFlow." />
      <div className="grid items-start gap-4 lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-8">
        <nav
          aria-label="Apartados de configuración"
          className="flex gap-1 overflow-x-auto p-1 max-lg:-mx-1 lg:flex-col"
        >
          {SECTIONS.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                cn(
                  'rounded-lg px-2.5 py-1.5 text-sm whitespace-nowrap text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                  isActive && 'bg-secondary font-medium text-foreground',
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <Outlet />
      </div>
    </>
  );
}
