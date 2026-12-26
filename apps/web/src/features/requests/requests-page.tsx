import { Plus, Search, SearchX } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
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
import { useCategories, useRequests, useSession } from '@/lib/api/hooks';
import type { RequestStatus, RequestType } from '@/lib/api/types';
import { STATUS_LABELS, TYPE_LABELS } from '@/lib/labels';

const PAGE_SIZE = 10;
const MAX_SEARCH = 120;
const ALL = 'ALL';
const SEE_OTHERS = ['requests.decide', 'finance.review', 'org.manage'] as const;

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
  const categories = useCategories().data ?? [];
  const categoryId = categories.find(({ id }) => id === params.get('category'))?.id;
  const mine = params.get('mine') === 'true' || undefined;
  const { permissions } = useSession();
  // Everybody else only sees their own.
  const seesOthers = SEE_OTHERS.some((permission) => permissions.includes(permission));
  const requests = useRequests({
    type,
    status,
    categoryId,
    mine,
    search: search.trim().slice(0, MAX_SEARCH),
    page,
    pageSize: PAGE_SIZE,
  });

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
  const hasFilters = Boolean(status || search || typeParam || categoryId || mine);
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
        <FilterSelect
          label="Categoría"
          allLabel="Todas las categorías"
          value={categoryId}
          options={Object.fromEntries(categories.map(({ id, name }) => [id, name]))}
          onChange={(value) => setFilter('category', value)}
        />
        {seesOthers && (
          <FilterSelect
            label="Solicitante"
            allLabel="De cualquiera"
            value={mine && 'true'}
            options={{ true: 'Solo las mías' }}
            onChange={(value) => setFilter('mine', value)}
          />
        )}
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
                  pageSize={PAGE_SIZE}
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
