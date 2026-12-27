import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router';
import { Pagination } from '@/components/shared/pagination';
import { Panel } from '@/components/shared/panel';
import { QueryState } from '@/components/shared/states';
import { Skeleton } from '@/components/ui/skeleton';
import { useBudgetBreakdown, useBudgetCommitments, useBudgetEntries } from '@/lib/api/hooks';
import type { Budget, BudgetBreakdown } from '@/lib/api/types';
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatMonth,
  formatRequestNumber,
} from '@/lib/format';
import { ENTRY_LABELS } from '@/lib/labels';
import { fillMonths } from './months';

const MonthlyChart = lazy(() => import('./monthly-chart'));
const PAGE_SIZE = 10;

const Nothing = ({ children }: { children: string }) => (
  <p className="p-5 text-sm text-muted-foreground">{children}</p>
);

function MonthlyConsumption({ budget, byMonth }: { budget: Budget } & BudgetBreakdown) {
  const points = fillMonths(budget, byMonth);
  return (
    <div className="relative p-5">
      <div aria-hidden>
        <Suspense fallback={<Skeleton className="h-60 w-full" />}>
          <MonthlyChart points={points} />
        </Suspense>
      </div>
      <table className="sr-only">
        <caption>Consumo por mes</caption>
        <tbody>
          {points.map(({ month, consumedMinor }) => (
            <tr key={month}>
              <th scope="row">{formatMonth(month)}</th>
              <td>{formatMoney(consumedMinor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CategoryConsumption({ byCategory }: BudgetBreakdown) {
  const highest = byCategory[0]?.consumedMinor ?? 0;
  return (
    <ul className="space-y-4 p-5">
      {byCategory.map(({ category, consumedMinor }) => (
        <li key={category.id} className="space-y-1.5 text-sm">
          <span className="flex justify-between gap-3">
            <span className="min-w-0">{category.name}</span>
            <span className="shrink-0 font-medium tabular-nums">{formatMoney(consumedMinor)}</span>
          </span>
          <span
            aria-hidden
            className="block h-2 rounded-r bg-primary"
            style={{ width: `${Math.max(1, (consumedMinor / highest) * 100)}%` }}
          />
        </li>
      ))}
    </ul>
  );
}

function Commitments({ budgetId }: { budgetId: string }) {
  const [page, setPage] = useState(1);
  return (
    <Panel title="Compras comprometidas" flush>
      <QueryState query={useBudgetCommitments(budgetId, page, PAGE_SIZE)}>
        {({ items, total }) =>
          total === 0 ? (
            <Nothing>Ninguna compra aprobada está esperando su gasto.</Nothing>
          ) : (
            <>
              <ul className="divide-y">
                {items.map((purchase) => (
                  <li key={purchase.id}>
                    <Link
                      to={`/requests/${purchase.id}`}
                      className="flex justify-between gap-3 px-5 py-3.5 text-sm outline-none hover:bg-muted/50 focus-visible:bg-muted"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{purchase.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {formatRequestNumber(purchase.number)} · Prevista el{' '}
                          {formatDate(purchase.spendDate)}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-medium tabular-nums">
                          {formatMoney(purchase.committedMinor)}
                        </span>
                        {purchase.committedMinor !== purchase.amountMinor && (
                          <span className="text-xs text-muted-foreground tabular-nums">
                            de {formatMoney(purchase.amountMinor)}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={total}
                onChange={setPage}
                label="Páginas de compras abiertas"
              />
            </>
          )
        }
      </QueryState>
    </Panel>
  );
}

function Entries({ budgetId }: { budgetId: string }) {
  const [page, setPage] = useState(1);
  return (
    <Panel title="Movimientos" flush>
      <QueryState query={useBudgetEntries(budgetId, page, PAGE_SIZE)}>
        {({ items, total }) =>
          total === 0 ? (
            <Nothing>Aún no se ha aprobado nada con este presupuesto.</Nothing>
          ) : (
            <>
              <ul className="divide-y">
                {items.map(({ id, type, amountMinor, request, actor, createdAt }) => (
                  <li key={id} className="flex justify-between gap-3 px-5 py-3.5 text-sm">
                    <span className="min-w-0">
                      <span className="block font-medium">{ENTRY_LABELS[type]}</span>
                      <Link
                        to={`/requests/${request.id}`}
                        className="block truncate text-primary underline-offset-4 hover:underline"
                      >
                        {formatRequestNumber(request.number)} · {request.title}
                      </Link>
                      <span className="text-xs text-muted-foreground">
                        {actor.name} · {formatDateTime(createdAt)}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {formatMoney(amountMinor)}
                    </span>
                  </li>
                ))}
              </ul>
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={total}
                onChange={setPage}
                label="Páginas de movimientos"
              />
            </>
          )
        }
      </QueryState>
    </Panel>
  );
}

/** Who spent what: only for managers of the team and finance. */
export function BudgetDetails({ budget }: { budget: Budget }) {
  const breakdown = useBudgetBreakdown(budget.id);
  const nothing = <Nothing>Todavía no hay gastos aprobados.</Nothing>;
  return (
    <>
      <div className="grid items-start gap-4 lg:grid-cols-[1.8fr_1fr]">
        <Panel title="Consumo por mes" flush>
          <QueryState query={breakdown}>
            {(data) =>
              data.byMonth.length === 0 ? nothing : <MonthlyConsumption budget={budget} {...data} />
            }
          </QueryState>
        </Panel>
        <Panel title="Consumo por categoría" flush>
          <QueryState query={breakdown}>
            {(data) => (data.byCategory.length === 0 ? nothing : <CategoryConsumption {...data} />)}
          </QueryState>
        </Panel>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Commitments budgetId={budget.id} />
        <Entries budgetId={budget.id} />
      </div>
    </>
  );
}
