import { lazy, Suspense, useEffect, useRef } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { LoadingRows, StartingUp } from '@/components/shared/states';
import { useConfig, useOptionalSession } from '@/lib/api/hooks';
import { Header } from './header';
import { SidebarContent } from './sidebar';

const DemoBar = lazy(async () => ({
  default: (await import('@/features/demo/demo-bar')).DemoBar,
}));

function Shell() {
  const { demoMode } = useConfig();
  const session = useOptionalSession();
  const { pathname, search } = useLocation();
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    if (main.current) main.current.scrollTop = 0;
  }, [pathname]);

  if (!session) return <Navigate to="/login" replace state={{ from: pathname + search }} />;
  return (
    <div className="flex h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground focus:not-sr-only focus:absolute focus:top-3 focus:left-3"
      >
        Saltar al contenido
      </a>
      {demoMode && (
        <Suspense fallback={<div className="h-11 bg-primary" />}>
          <DemoBar />
        </Suspense>
      )}
      <div className="flex min-h-0 flex-1">
        <aside className="w-60 shrink-0 border-r bg-card max-lg:hidden">
          <SidebarContent />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header>
            <Header />
          </header>
          <main
            ref={main}
            id="main"
            tabIndex={-1}
            className="flex-1 [scrollbar-gutter:stable] overflow-y-auto px-4 py-6 outline-none md:px-8 md:py-8"
          >
            <div className="mx-auto max-w-6xl space-y-6">
              <Suspense fallback={<LoadingRows />}>
                <Outlet />
              </Suspense>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}

export function AppLayout() {
  return (
    <Suspense fallback={<StartingUp />}>
      <Shell />
    </Suspense>
  );
}
