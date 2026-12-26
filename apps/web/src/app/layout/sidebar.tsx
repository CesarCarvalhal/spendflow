import { NavLink } from 'react-router';
import { Logo } from '@/components/shared/logo';
import { useSession } from '@/lib/api/hooks';
import { ROLE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { navigationFor } from '../navigation';

export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { permissions, role, teams } = useSession();
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-15 items-center px-5">
        <Logo />
      </div>
      <nav aria-label="Principal" className="flex-1 space-y-0.5 px-3 py-3">
        {navigationFor(permissions).map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                isActive && 'bg-secondary font-medium text-foreground',
              )
            }
          >
            <Icon aria-hidden className="size-4" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t px-5 py-4 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">{ROLE_LABELS[role]}</p>
        <p className="mt-0.5">{teams.map(({ name }) => name).join(', ')}</p>
      </div>
    </div>
  );
}
