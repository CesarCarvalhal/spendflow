import type { ReactNode } from 'react';

/** Something to know before going on. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-pretty">
      {children}
    </div>
  );
}
