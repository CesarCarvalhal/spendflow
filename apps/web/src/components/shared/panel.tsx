import { type ReactNode, useId } from 'react';
import { cn } from '@/lib/utils';

/** Titled card. `flush` lets lists and tables reach the edges. */
export function Panel({
  title,
  action,
  flush = false,
  className,
  children,
}: {
  title: string;
  action?: ReactNode;
  flush?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn('min-w-0 overflow-hidden rounded-xl border bg-card', className)}
    >
      <div className="flex min-h-13 items-center justify-between gap-3 border-b px-5 py-2.5">
        <h2 id={titleId} className="text-sm font-semibold">
          {title}
        </h2>
        {action}
      </div>
      <div className={cn(!flush && 'p-5')}>{children}</div>
    </section>
  );
}
