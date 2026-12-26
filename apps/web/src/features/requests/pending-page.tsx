import { CircleCheck } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { RequestTable } from '@/components/shared/request-list';
import { EmptyState, QueryState } from '@/components/shared/states';
import { usePendingApprovals } from '@/lib/api/hooks';
import { RequestTabs } from './request-tabs';

export function PendingPage() {
  const approvals = usePendingApprovals();
  return (
    <>
      <PageHeader title="Solicitudes" description="Las más antiguas aparecen primero." />
      <RequestTabs />
      <div className="overflow-hidden rounded-xl border bg-card">
        <QueryState query={approvals}>
          {(items) =>
            items.length === 0 ? (
              <EmptyState
                icon={CircleCheck}
                title="Todo al día"
                description="No hay solicitudes esperando tu decisión."
              />
            ) : (
              <RequestTable requests={items} />
            )
          }
        </QueryState>
      </div>
    </>
  );
}
