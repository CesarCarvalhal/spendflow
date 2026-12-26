import { NavLink } from 'react-router';
import { useCanDecide, usePendingApprovals } from '@/lib/api/hooks';
import { cn } from '@/lib/utils';

const tabClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    '-mb-px flex h-10 items-center gap-2 border-b-2 border-transparent text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground focus-visible:underline',
    isActive && 'border-primary font-medium text-foreground',
  );

/** Only people who can decide have a second view. */
export function RequestTabs() {
  const canDecide = useCanDecide();
  // Only the total is needed.
  const count = usePendingApprovals({ pageSize: 1 }, canDecide).data?.total ?? 0;
  if (!canDecide) return null;
  return (
    <nav aria-label="Vistas de solicitudes" className="flex gap-5 border-b">
      <NavLink to="/requests" end className={tabClass}>
        Todas
      </NavLink>
      <NavLink to="/requests/pending" className={tabClass}>
        Pendientes de mí
        {count > 0 && (
          <span className="rounded-full bg-primary px-1.5 text-xs leading-5 font-medium text-primary-foreground tabular-nums">
            {count}
          </span>
        )}
      </NavLink>
    </nav>
  );
}
