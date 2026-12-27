import { FileSearch, Undo2 } from 'lucide-react';
import { useParams } from 'react-router';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { DetailState } from '@/components/shared/states';
import { StatusBadge } from '@/components/shared/status-badge';
import { useRequest, useRequestHistory } from '@/lib/api/hooks';
import type { RequestDetail } from '@/lib/api/types';
import { formatRequestNumber } from '@/lib/format';
import { actorName, TYPE_LABELS } from '@/lib/labels';
import { ApprovalSteps } from './approval-steps';
import { CommentForm } from './comment-form';
import { LinkedExpenses } from './linked-expenses';
import { RequestActions } from './request-actions';
import { BudgetImpact, RequestData } from './request-data';
import { RequestHistory } from './request-history';

function ReturnNotice({ request }: { request: RequestDetail }) {
  const history = useRequestHistory(request.id);
  const event = history.data?.items.find(({ action }) => action === 'request.returned');
  if (request.status !== 'RETURNED' || !event) return null;
  return (
    <div className="flex gap-3 rounded-xl border border-warning/30 bg-warning/8 px-5 py-4 text-sm">
      <Undo2 aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
      <div>
        <p className="font-medium">{actorName(event.actor)} la ha devuelto para corregir</p>
        <p className="mt-1 whitespace-pre-line">{event.comment}</p>
      </div>
    </div>
  );
}

function RequestContent({ request }: { request: RequestDetail }) {
  const { round } = request;
  const steps = request.steps.filter((step) => step.round === round);
  return (
    <>
      <PageHeader
        title={request.title}
        description={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="tabular-nums">
              {formatRequestNumber(request.number)} · {TYPE_LABELS[request.type]}
            </span>
            <StatusBadge status={request.status} currentStep={request.currentStep} />
          </div>
        }
        actions={<RequestActions request={request} />}
      />
      <ReturnNotice request={request} />
      <div className="grid items-start gap-4 lg:grid-cols-[1.8fr_1fr]">
        <div className="min-w-0 space-y-4">
          <RequestData request={request} />
          {request.type === 'PURCHASE' && ['APPROVED', 'CLOSED'].includes(request.status) && (
            <LinkedExpenses purchase={request} />
          )}
          <Panel title="Historial">
            {request.allowedActions.includes('comment') && <CommentForm requestId={request.id} />}
            <RequestHistory requestId={request.id} />
          </Panel>
        </div>
        <div className="min-w-0 space-y-4 max-lg:order-first">
          {steps.length > 0 && (
            <Panel title={round > 1 ? `Aprobación · Ronda ${round}` : 'Aprobación'}>
              <ApprovalSteps steps={steps} />
            </Panel>
          )}
          <BudgetImpact request={request} />
        </div>
      </div>
    </>
  );
}

export function RequestPage() {
  const { id = '' } = useParams();
  return (
    <DetailState
      query={useRequest(id)}
      icon={FileSearch}
      title="No encontramos esta solicitud"
      back={{ to: '/requests', label: 'Ver solicitudes' }}
    >
      {(request) => <RequestContent request={request} />}
    </DetailState>
  );
}
