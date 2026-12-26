import type { ReactNode } from 'react';
import { Link } from 'react-router';

export function StatCard({
  label,
  value,
  hint,
  to,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  to: string;
}) {
  return (
    <Link
      to={to}
      className="min-w-0 rounded-xl border bg-card p-5 transition-colors outline-none hover:border-primary/30 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 truncate text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </Link>
  );
}
