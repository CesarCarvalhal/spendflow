import { Suspense, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router';
import { LoadingRows } from '@/components/shared/states';
import { useSession } from '@/lib/api/hooks';
import { DemoBar } from './demo-bar';
import { Header } from './header';
import { SidebarContent } from './sidebar';

function Shell() {
  const { demoMode } = useSession();
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    if (main.current) main.current.scrollTop = 0;
  }, [pathname]);

  return (
    <div className="flex h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground focus:not-sr-only focus:absolute focus:top-3 focus:left-3"
      >
        Saltar al contenido
      </a>
      <aside className="w-60 shrink-0 border-r bg-card max-lg:hidden">
        <SidebarContent />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header>
          {demoMode && <DemoBar />}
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
  );
}

export function AppLayout() {
  return (
    <Suspense fallback={<LoadingRows rows={6} />}>
      <Shell />
    </Suspense>
  );
}
