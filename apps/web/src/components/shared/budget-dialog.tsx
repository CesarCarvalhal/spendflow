import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Input } from '@/components/ui/input';
import { useSaveBudget, useTeams } from '@/lib/api/hooks';
import type { Budget } from '@/lib/api/types';
import { toMoneyInput, today } from '@/lib/format';
import { moneySchema, nameSchema } from '@/lib/schemas';
import { FormDialog } from './form-dialog';
import { describeField, FormField } from './form-field';
import { SelectInput } from './select-input';

const schema = z
  .object({
    teamId: z.string().min(1, 'Elige un equipo.'),
    name: nameSchema,
    startsOn: z.string().min(1, 'Elige la fecha.'),
    endsOn: z.string().min(1, 'Elige la fecha.'),
    amount: moneySchema,
  })
  // ISO dates sort like text.
  .refine(({ startsOn, endsOn }) => startsOn <= endsOn, {
    path: ['endsOn'],
    message: 'No puede terminar antes de empezar.',
  });

/** Creates a budget, by default for the whole year, or edits one. */
export function BudgetDialog({
  budget,
  teamId = '',
  onClose,
}: {
  budget?: Budget;
  teamId?: string;
  onClose: () => void;
}) {
  const save = useSaveBudget(budget?.id);
  const teams = useTeams().data ?? [];
  const year = today().slice(0, 4);
  const { register, control, handleSubmit, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: budget
      ? {
          teamId: budget.team.id,
          name: budget.name,
          startsOn: budget.startsOn,
          endsOn: budget.endsOn,
          amount: toMoneyInput(budget.amountMinor),
        }
      : {
          teamId,
          name: year,
          startsOn: `${year}-01-01`,
          endsOn: `${year}-12-31`,
          amount: '',
        },
  });
  const { errors } = formState;
  const input = (name: 'name' | 'startsOn' | 'endsOn' | 'amount') => ({
    ...describeField(name, errors[name]?.message),
    ...register(name),
  });
  return (
    <FormDialog
      title={budget ? `Editar el presupuesto de ${budget.team.name}` : 'Nuevo presupuesto'}
      description={
        budget
          ? 'Las fechas solo se pueden cambiar mientras no tenga movimientos.'
          : 'Las compras y los gastos que se aprueben en esas fechas irán a este presupuesto.'
      }
      confirm={budget ? 'Guardar' : 'Crear presupuesto'}
      mutation={save}
      onSubmit={handleSubmit(({ amount, ...values }) =>
        save.mutate({ ...values, amountMinor: amount }, { onSuccess: onClose }),
      )}
      onClose={onClose}
    >
      {!budget && !teamId && (
        <FormField id="teamId" label="Equipo" error={errors.teamId?.message}>
          <Controller
            control={control}
            name="teamId"
            render={({ field }) => (
              <SelectInput
                id="teamId"
                {...field}
                options={teams}
                placeholder="Elige un equipo"
                error={errors.teamId?.message}
              />
            )}
          />
        </FormField>
      )}
      <FormField id="name" label="Nombre" error={errors.name?.message}>
        <Input {...input('name')} autoComplete="off" />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="startsOn" label="Desde" error={errors.startsOn?.message}>
          <Input {...input('startsOn')} type="date" />
        </FormField>
        <FormField id="endsOn" label="Hasta" error={errors.endsOn?.message}>
          <Input {...input('endsOn')} type="date" />
        </FormField>
      </div>
      <FormField id="amount" label="Importe (€)" error={errors.amount?.message}>
        <Input {...input('amount')} inputMode="decimal" autoComplete="off" placeholder="0,00" />
      </FormField>
    </FormDialog>
  );
}
