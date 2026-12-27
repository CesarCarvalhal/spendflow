import { Panel } from '@/components/shared/panel';
import { RequestRows } from '@/components/shared/request-list';
import { QueryState } from '@/components/shared/states';
import { useRequests } from '@/lib/api/hooks';
import type { RequestDetail } from '@/lib/api/types';
import { formatMoney } from '@/lib/format';

/** What was really spent of an approved purchase. */
export function LinkedExpenses({ purchase }: { purchase: RequestDetail }) {
  const expenses = useRequests({ purchaseId: purchase.id, sort: 'createdAt', pageSize: 100 });
  const { committedMinor } = purchase;
  return (
    <Panel title="Gastos de esta compra" flush>
      {committedMinor !== null && (
        <p className="border-b px-5 py-3.5 text-sm text-pretty text-muted-foreground">
          {committedMinor > 0
            ? `Quedan ${formatMoney(committedMinor)} comprometidos. Se liberan al registrar el gasto o al cerrar la compra.`
            : 'Ya no queda dinero comprometido.'}
        </p>
      )}
      <QueryState query={expenses}>
        {({ items }) =>
          items.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">
              Aún no hay gastos vinculados que puedas consultar.
            </p>
          ) : (
            <RequestRows requests={items} />
          )
        }
      </QueryState>
    </Panel>
  );
}
