import { Check, CircleDashed, Clock, Minus, Undo2, X } from 'lucide-react';
import type { ApprovalStep, StepStatus } from '@/lib/api/types';
import { formatDateTime, formatMoney } from '@/lib/format';
import { STEP_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

const STEP_STATUS = {
  WAITING: { label: 'En espera', icon: CircleDashed, tone: 'text-muted-foreground' },
  ACTIVE: { label: 'Decidiendo ahora', icon: Clock, tone: 'border-info/30 bg-info/8 text-info' },
  APPROVED: {
    label: 'Aprobado',
    icon: Check,
    tone: 'border-success/30 bg-success/10 text-success',
  },
  RETURNED: {
    label: 'Devuelto',
    icon: Undo2,
    tone: 'border-warning/30 bg-warning/10 text-warning',
  },
  REJECTED: {
    label: 'Rechazado',
    icon: X,
    tone: 'border-destructive/30 bg-destructive/8 text-destructive',
  },
  SKIPPED: { label: 'No fue necesario', icon: Minus, tone: 'text-muted-foreground' },
} satisfies Record<StepStatus, object>;

export function ApprovalSteps({ steps }: { steps: ApprovalStep[] }) {
  return (
    <ol className="space-y-5">
      {steps.map((step, index) => {
        const { label, icon: Icon, tone } = STEP_STATUS[step.status];
        return (
          <li key={step.id} className="relative flex gap-3">
            {index < steps.length - 1 && (
              <span aria-hidden className="absolute top-8 -bottom-4 left-3.5 w-px bg-border" />
            )}
            <span
              aria-hidden
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-full border',
                tone,
              )}
            >
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 pt-0.5 text-sm">
              <p className="font-medium">
                {STEP_LABELS[step.type]}
                {step.assignee && (
                  <span className="font-normal text-muted-foreground"> · {step.assignee.name}</span>
                )}
              </p>
              {step.origin === 'BUDGET' && (
                <p className="text-xs text-muted-foreground">Añadido por falta de presupuesto</p>
              )}
              <p className="text-xs text-muted-foreground">
                {label}
                {step.decidedBy && step.decidedAt && (
                  <>
                    {' '}
                    por {step.decidedBy.name}, {formatDateTime(step.decidedAt)}
                  </>
                )}
              </p>
              {step.authorizedOverrunMinor !== null && (
                <p className="text-xs text-muted-foreground">
                  Autorizó un exceso de {formatMoney(step.authorizedOverrunMinor)}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
