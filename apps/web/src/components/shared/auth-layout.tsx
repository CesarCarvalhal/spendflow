import type { ReactNode } from 'react';
import { Logo } from '@/components/shared/logo';

export function AuthLayout({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-4 py-10">
      <title>{`${title} · SpendFlow`}</title>
      <Logo />
      <div className="w-full max-w-sm space-y-6 rounded-xl border bg-card p-6">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-pretty text-muted-foreground">{description}</p>
        </div>
        {children}
      </div>
    </main>
  );
}
