import { ChevronRight } from 'lucide-react';
import { Fragment } from 'react';
import { Link, useLocation } from 'react-router';

const LABELS: Record<string, string> = {
  requests: 'Solicitudes',
  pending: 'Pendientes de mí',
  purchases: 'Compras',
  expenses: 'Gastos',
  new: 'Crear',
  edit: 'Editar',
  budgets: 'Presupuestos',
  team: 'Equipo',
  settings: 'Configuración',
  users: 'Usuarios',
  categories: 'Categorías',
  forms: 'Formularios',
  'approval-rules': 'Reglas de aprobación',
  audit: 'Auditoría',
};

export function Breadcrumbs() {
  const { pathname } = useLocation();
  const segments = pathname.split('/').filter(Boolean);
  const crumbs = [
    { label: 'Overview', to: '/' },
    ...segments.map((segment, index) => ({
      label: LABELS[segment] ?? 'Detalle',
      to: `/${segments.slice(0, index + 1).join('/')}`,
    })),
  ];
  return (
    <nav aria-label="Ruta de navegación" className="min-w-0">
      <ol className="flex items-center gap-1.5 text-sm">
        {crumbs.map(({ label, to }, index) => {
          const isLast = index === crumbs.length - 1;
          return (
            <Fragment key={to}>
              {index > 0 && (
                <li aria-hidden className="max-md:hidden">
                  <ChevronRight className="size-3.5 text-muted-foreground" />
                </li>
              )}
              <li className={isLast ? 'truncate' : 'max-md:hidden'}>
                {isLast ? (
                  <span aria-current="page" className="font-medium">
                    {label}
                  </span>
                ) : (
                  <Link to={to} className="text-muted-foreground hover:text-foreground">
                    {label}
                  </Link>
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
