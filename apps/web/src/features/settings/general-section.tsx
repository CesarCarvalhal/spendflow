import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormError } from '@/components/shared/form-error';
import { describeField, FormField } from '@/components/shared/form-field';
import { Panel } from '@/components/shared/panel';
import { QueryState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useOrganizationSettings, useUpdateOrganization } from '@/lib/api/hooks';
import type { OrganizationSettings } from '@/lib/api/types';
import { nameSchema } from '@/lib/schemas';

const schema = z.object({
  name: nameSchema,
  thresholds: z.string().transform((text, context) => {
    const values = text
      .split(/[\s,;%]+/)
      .filter(Boolean)
      .map(Number);
    const areValid = values.every((value) => Number.isInteger(value) && value >= 1 && value <= 100);
    if (areValid && values.length >= 1 && values.length <= 5) {
      return [...new Set(values)].sort((a, b) => a - b);
    }
    context.addIssue({
      code: 'custom',
      message: 'Escribe entre uno y cinco porcentajes del 1 al 100, separados por comas.',
    });
    return z.NEVER;
  }),
});

const toValues = ({ name, budgetAlertThresholds }: OrganizationSettings) => ({
  name,
  thresholds: budgetAlertThresholds.join(', '),
});

function CompanyForm({ settings }: { settings: OrganizationSettings }) {
  const save = useUpdateOrganization();
  const { register, handleSubmit, reset, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: toValues(settings),
  });
  const { errors, isDirty } = formState;
  const submit = handleSubmit(({ name, thresholds }) =>
    save.mutate(
      { name, budgetAlertThresholds: thresholds },
      { onSuccess: (saved) => reset(toValues(saved)) },
    ),
  );
  return (
    <form noValidate className="max-w-md space-y-5" onSubmit={(event) => void submit(event)}>
      <FormField id="name" label="Nombre" error={errors.name?.message}>
        <Input {...describeField('name', errors.name?.message)} {...register('name')} />
      </FormField>
      <FormField id="currency" label="Moneda" hint="No se puede cambiar.">
        <Input {...describeField('currency')} value={settings.currency} readOnly disabled />
      </FormField>
      <FormField
        id="thresholds"
        label="Avisos de presupuesto (%)"
        error={errors.thresholds?.message}
        hint="Avisaremos a los responsables del equipo y a quien gestiona los presupuestos."
      >
        <Input
          {...describeField('thresholds', errors.thresholds?.message)}
          {...register('thresholds')}
          autoComplete="off"
        />
      </FormField>
      <FormError error={save.error} />
      <div className="flex items-center gap-3">
        <Button type="submit" size="lg" disabled={!isDirty || save.isPending}>
          {save.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {save.isSuccess && !isDirty && 'Guardado'}
        </span>
      </div>
    </form>
  );
}

export function GeneralSection() {
  return (
    <Panel title="Empresa">
      <QueryState query={useOrganizationSettings()}>
        {(settings) => <CompanyForm settings={settings} />}
      </QueryState>
    </Panel>
  );
}
