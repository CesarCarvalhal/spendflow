import type { UseQueryResult } from '@tanstack/react-query';
import { CircleAlert, type LucideIcon } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api/client';

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  wholePage = false,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  /** The state replaces the page, so its title is the page heading. */
  wholePage?: boolean;
}) {
  const Title = wholePage ? 'h1' : 'p';
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-4 flex size-10 items-center justify-center rounded-lg border bg-background">
        <Icon aria-hidden className="size-5 text-muted-foreground" />
      </span>
      {wholePage && <title>{`${title} · SpendFlow`}</title>}
      <Title className="text-sm font-medium">{title}</Title>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-pretty text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  return (
    <div role="alert">
      <EmptyState
        icon={CircleAlert}
        title="No hemos podido cargar esta información"
        description="Comprueba tu conexión e inténtalo de nuevo."
        action={
          onRetry && (
            <Button variant="outline" onClick={onRetry}>
              Reintentar
            </Button>
          )
        }
      />
    </div>
  );
}

export function LoadingRows({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" className="space-y-3 p-5">
      <span className="sr-only">Cargando…</span>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-9 w-full" />
      ))}
    </div>
  );
}

/** The first answer of the server. A free one sleeps without visits and takes a while to wake up. */
export function StartingUp() {
  const [isSlow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 3000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="mx-auto max-w-sm px-4 pt-[20vh]">
      <title>SpendFlow</title>
      <LoadingRows />
      <p role="status" className="text-center text-sm text-pretty text-muted-foreground">
        {isSlow && 'El servidor se está despertando. Puede tardar hasta un minuto.'}
      </p>
    </div>
  );
}

/** Loading and error states for a query, so pages only describe the data. */
export function QueryState<T>({
  query,
  loading = <LoadingRows />,
  children,
}: {
  query: Pick<UseQueryResult<T>, 'data' | 'isError' | 'refetch'>;
  loading?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return children(query.data);
  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />;
  return loading;
}

/** The same for a page about one thing, which may not exist or be out of reach. */
export function DetailState<T>({
  query,
  icon,
  title,
  back,
  children,
}: {
  query: Pick<UseQueryResult<T>, 'data' | 'error' | 'refetch'>;
  icon: LucideIcon;
  title: string;
  back: { to: string; label: string };
  children: (data: T) => ReactNode;
}) {
  const { data, error } = query;
  if (data !== undefined) return children(data);
  if (!error) return <LoadingRows rows={6} />;
  // Whatever is not an id gets a 400.
  if (!(error instanceof ApiError) || ![400, 404].includes(error.status)) {
    return <ErrorState onRetry={() => void query.refetch()} />;
  }
  return (
    <EmptyState
      icon={icon}
      wholePage
      title={title}
      description="Puede que no exista o que no tengas acceso."
      action={
        <Button asChild variant="outline">
          <Link to={back.to}>{back.label}</Link>
        </Button>
      }
    />
  );
}
