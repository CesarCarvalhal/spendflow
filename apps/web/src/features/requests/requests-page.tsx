import { ChevronLeft, ChevronRight, Plus, Search, SearchX } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/shared/page-header';
import { RequestTable } from '@/components/shared/request-list';
import { EmptyState, LoadingRows, QueryState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useRequests } from '@/lib/api/hooks';
import type { RequestStatus, RequestType } from '@/lib/api/types';
import { STATUS_LABELS, TYPE_LABELS } from '@/lib/labels';
import { RequestTabs } from './request-tabs';

const PAGE_SIZE = 10;
const ALL = 'ALL';

const COPY = {
  ALL: {
    title: 'Solicitudes',
    description: 'Compras y gastos que puedes consultar.',
    create: null,
  },
  PURCHASE: {
    title: 'Compras',
    description: 'Peticiones que se aprueban antes de gastar.',
    create: { to: '/purchases/new', label: 'Crear compra' },
  },
  EXPENSE: {
    title: 'Gastos',
    description: 'Pagos ya realizados que hay que justificar.',
    create: { to: '/expenses/new', label: 'Registrar gasto' },
  },
} satisfies Record<string, { title: string; description: string; create: object | null }>;

const isKeyOf = <T extends object>(labels: T, value: string | null): value is keyof T & string =>
  value !== null && value in labels;

function FilterSelect({
  label,
  allLabel,
  value,
  options,
  onChange,
}: {
  label: string;
  allLabel: string;
  value: string | undefined;
  options: Record<string, string>;
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value ?? ALL} onValueChange={(next) => onChange(next === ALL ? '' : next)}>
      <SelectTrigger aria-label={label} className="min-w-40 bg-card max-sm:flex-1">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {Object.entries(options).map(([option, text]) => (
          <SelectItem key={option} value={option}>
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Pagination({
  page,
  total,
  onChange,
}: {
  page: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const pages = Math.ceil(total / PAGE_SIZE);
  return (
    <nav
      aria-label="Paginación"
      className="flex items-center justify-between gap-3 border-t px-5 py-3 text-sm text-muted-foreground"
    >
      <span className="tabular-nums">
        {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} de {total}
      </span>
      {pages > 1 && (
        <span className="flex gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="Página anterior"
            disabled={page <= 1}
            onClick={() => onChange(page - 1)}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Página siguiente"
            disabled={page >= pages}
            onClick={() => onChange(page + 1)}
          >
            <ChevronRight aria-hidden />
          </Button>
        </span>
      )}
    </nav>
  );
}

/** The same list serves "Solicitudes", "Compras" and "Gastos". Filters live in the URL. */
export function RequestsPage({ type: fixedType }: { type?: RequestType }) {
  const [params, setParams] = useSearchParams();
  const statusParam = params.get('status');
  const typeParam = params.get('type');
  const status: RequestStatus | undefined = isKeyOf(STATUS_LABELS, statusParam)
    ? statusParam
    : undefined;
  const type = fixedType ?? (isKeyOf(TYPE_LABELS, typeParam) ? typeParam : undefined);
  const search = params.get('search') ?? '';
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const requests = useRequests({ type, status, search, page, pageSize: PAGE_SIZE });

  const setFilter = (key: string, value: string) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        if (key !== 'page') next.delete('page');
        return next;
      },
      { replace: key === 'search' },
    );

  const { title, description, create } = COPY[fixedType ?? 'ALL'];
  const hasFilters = Boolean(status || search || typeParam);
  const createButton: ReactNode = create && (
    <Button asChild size="lg">
      <Link to={create.to}>
        <Plus aria-hidden />
        {create.label}
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader title={title} description={description} actions={createButton} />
      {!fixedType && <RequestTabs />}
      <div className="flex flex-wrap gap-2">
        <div className="relative w-full sm:w-72">
          <Search
            aria-hidden
            className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label="Buscar en la lista"
            placeholder="Número, título, proveedor…"
            value={search}
            onChange={(event) => setFilter('search', event.target.value)}
            className="bg-card pl-8"
          />
        </div>
        {!fixedType && (
          <FilterSelect
            label="Tipo"
            allLabel="Todos los tipos"
            value={type}
            options={TYPE_LABELS}
            onChange={(value) => setFilter('type', value)}
          />
        )}
        <FilterSelect
          label="Estado"
          allLabel="Todos los estados"
          value={status}
          options={STATUS_LABELS}
          onChange={(value) => setFilter('status', value)}
        />
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <QueryState query={requests} loading={<LoadingRows rows={6} />}>
          {({ items, total }) =>
            items.length === 0 ? (
              <EmptyState
                icon={SearchX}
                title={hasFilters ? 'Nada coincide con los filtros' : 'Aún no hay nada aquí'}
                description={
                  hasFilters
                    ? 'Prueba con otro estado o cambia el texto de búsqueda.'
                    : 'Cuando haya solicitudes, aparecerán en esta lista.'
                }
                action={
                  hasFilters && (
                    <Button variant="outline" onClick={() => setParams({})}>
                      Quitar filtros
                    </Button>
                  )
                }
              />
            ) : (
              <>
                <RequestTable requests={items} />
                <Pagination
                  page={page}
                  total={total}
                  onChange={(next) => setFilter('page', next > 1 ? String(next) : '')}
                />
              </>
            )
          }
        </QueryState>
      </div>
    </>
  );
}
