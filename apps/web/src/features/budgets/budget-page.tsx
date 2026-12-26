import { ChartPie } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { BudgetBar, BudgetLegend } from '@/components/shared/budget-bar';
import { BudgetDialog } from '@/components/shared/budget-dialog';
import { FormDialog } from '@/components/shared/form-dialog';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { DetailState } from '@/components/shared/states';
import { ThresholdBadge } from '@/components/shared/threshold-badge';
import { Button } from '@/components/ui/button';
import { useBudget, useDeleteBudget, useSession } from '@/lib/api/hooks';
import type { Budget } from '@/lib/api/types';
import { formatDate } from '@/lib/format';
import { BudgetDetails } from './budget-details';
import { BudgetFigures } from './budget-figures';

function Totals({ budget }: { budget: Budget }) {
  return (
    <Panel title="Situación actual" action={<BudgetLegend />}>
      <BudgetBar budget={budget} />
      <BudgetFigures totals={budget} />
      <p className="mt-5 text-xs text-muted-foreground">
        Comprometido son compras aprobadas que aún no tienen su gasto. Lo pendiente de aprobar no
        resta: solo se muestra para que lo tengas en cuenta.
      </p>
    </Panel>
  );
}

function BudgetActions({ budget }: { budget: Budget }) {
  const { permissions } = useSession();
  const navigate = useNavigate();
  const remove = useDeleteBudget(budget.id);
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null);
  const close = () => setOpen(null);
  if (!permissions.includes('budgets.manage')) return null;
  return (
    <>
      <Button variant="outline" size="lg" onClick={() => setOpen('delete')}>
        Borrar
      </Button>
      <Button size="lg" onClick={() => setOpen('edit')}>
        Editar
      </Button>
      {open === 'edit' && <BudgetDialog budget={budget} onClose={close} />}
      {open === 'delete' && (
        <FormDialog
          title={`Borrar el presupuesto de ${budget.team.name}`}
          description="Solo es posible mientras no tenga movimientos. No se puede deshacer."
          confirm="Borrar"
          isDestructive
          mutation={remove}
          onSubmit={() => remove.mutate(undefined, { onSuccess: () => void navigate('/budgets') })}
          onClose={close}
        />
      )}
    </>
  );
}

export function BudgetPage() {
  const { id = '' } = useParams();
  return (
    <DetailState
      query={useBudget(id)}
      icon={ChartPie}
      title="No encontramos este presupuesto"
      back={{ to: '/budgets', label: 'Ver presupuestos' }}
    >
      {(budget) => (
        <>
          <PageHeader
            title={budget.team.name}
            description={`${budget.name} · Del ${formatDate(budget.startsOn)} al ${formatDate(budget.endsOn)}`}
            actions={
              <>
                <ThresholdBadge budget={budget} />
                <BudgetActions budget={budget} />
              </>
            }
          />
          <Totals budget={budget} />
          {budget.canSeeDetails && <BudgetDetails budget={budget} />}
        </>
      )}
    </DetailState>
  );
}
