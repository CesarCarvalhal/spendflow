import type { RequestStatus, RequestSummary } from '@/lib/api/types';
import { STATUS_LABELS, STEP_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

const TONES: Record<RequestStatus, string> = {
  DRAFT: 'bg-muted text-muted-foreground',
  PENDING_APPROVAL: 'bg-info/8 text-info',
  RETURNED: 'bg-warning/10 text-warning',
  APPROVED: 'bg-success/10 text-success',
  REJECTED: 'bg-destructive/8 text-destructive',
  CANCELLED: 'bg-muted text-muted-foreground',
  CLOSED: 'bg-secondary text-secondary-foreground',
};

export function StatusBadge({
  status,
  currentStep,
}: {
  status: RequestStatus;
  currentStep?: RequestSummary['currentStep'];
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap',
        TONES[status],
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {currentStep
        ? `Pendiente de ${STEP_LABELS[currentStep.type].toLowerCase()}`
        : STATUS_LABELS[status]}
    </span>
  );
}
