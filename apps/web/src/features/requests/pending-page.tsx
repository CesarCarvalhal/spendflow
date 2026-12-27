import { CircleCheck } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { RequestTable } from '@/components/shared/request-list';
import { EmptyState, QueryState } from '@/components/shared/states';
import { usePendingApprovals, useSession } from '@/lib/api/hooks';
import { FilterSelect } from './filter-select';
import { RequestTabs } from './request-tabs';

const PAGE_SIZE = 10;

export function PendingPage() {
  const isAdmin = useSession().role === 'ADMIN';
  const [params, setParams] = useSearchParams();
  const scope = isAdmin && params.get('scope') === 'all' ? 'all' : undefined;
  const page = Math.max(1, Math.trunc(Number(params.get('page'))) || 1);
  const approvals = usePendingApprovals({ scope, page, pageSize: PAGE_SIZE });
  return (
    <>
      <PageHeader
        title="Solicitudes"
        description="Esperan tu decisión. Primero, las que llevan más tiempo enviadas."
      />
      <RequestTabs />
      {isAdmin && (
        <div className="flex">
          <FilterSelect
            label="Alcance"
            allLabel="Las que me tocan"
            value={scope}
            options={{ all: 'También las de otros' }}
            onChange={(value) => setParams(value ? { scope: value } : {})}
          />
        </div>
      )}
      <div className="overflow-hidden rounded-xl border bg-card">
        <QueryState query={approvals}>
          {({ items, total }) =>
            items.length === 0 ? (
              <EmptyState
                icon={CircleCheck}
                title="Todo al día"
                description="No hay solicitudes esperando tu decisión."
              />
            ) : (
              <>
                <RequestTable requests={items} />
                <Pagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={total}
                  onChange={(next) =>
                    setParams({ ...(scope && { scope }), ...(next > 1 && { page: String(next) }) })
                  }
                />
              </>
            )
          }
        </QueryState>
      </div>
    </>
  );
}
