import { NavLink } from 'react-router';
import { useSession } from '@/lib/api/hooks';
import { ROLE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { navigationFor } from '../navigation';

function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-[0.95rem] font-semibold tracking-tight">
      <svg aria-hidden viewBox="0 0 24 24" className="size-7">
        <rect width="24" height="24" rx="6.5" className="fill-primary" />
        <path
          d="M16.3 8.4c-1-1-2.4-1.5-4.2-1.5-2.3 0-3.9 1-3.9 2.6 0 3.7 8 1.4 8 5 0 1.7-1.7 2.6-4 2.6-1.9 0-3.4-.6-4.5-1.7"
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
          className="stroke-primary-foreground"
        />
      </svg>
      SpendFlow
    </span>
  );
}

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
