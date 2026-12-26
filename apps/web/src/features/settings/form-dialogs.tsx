import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { Checkbox } from '@/components/shared/checkbox';
import { FormDialog } from '@/components/shared/form-dialog';
import { describeField, FormField } from '@/components/shared/form-field';
import { SelectInput } from '@/components/shared/select-input';
import { Input } from '@/components/ui/input';
import { useCategories, useCreateForm, useForms, useUpdateForm } from '@/lib/api/hooks';
import type { FormSummary } from '@/lib/api/types';
import { TYPE_LABELS } from '@/lib/labels';
import { nameSchema } from '@/lib/schemas';

const TYPE_OPTIONS = Object.entries(TYPE_LABELS).map(([id, name]) => ({ id, name }));

const createSchema = z.object({ name: nameSchema, requestType: z.enum(['PURCHASE', 'EXPENSE']) });

/** With `source`, the new form starts with the same fields. */
export function CreateFormDialog({
  source,
  onClose,
}: {
  source?: FormSummary;
  onClose: () => void;
}) {
  const create = useCreateForm();
  const navigate = useNavigate();
  const { register, control, handleSubmit, formState } = useForm<z.infer<typeof createSchema>>({
    resolver: zodResolver(createSchema),
    defaultValues: {
      name: source ? `Copia de ${source.name}`.slice(0, 80) : '',
      requestType: source?.requestType ?? 'PURCHASE',
    },
  });
  const error = formState.errors.name?.message;
  return (
    <FormDialog
      title={source ? `Duplicar «${source.name}»` : 'Nuevo formulario'}
      description="Empieza inactivo: nadie lo verá hasta que lo actives."
      confirm={source ? 'Duplicar' : 'Crear formulario'}
      mutation={create}
      onSubmit={handleSubmit((values) =>
        create.mutate(
          { ...values, copyFromId: source?.id },
          { onSuccess: ({ id }) => void navigate(`/settings/forms/${id}`) },
        ),
      )}
      onClose={onClose}
    >
      <FormField id="name" label="Nombre" error={error}>
        <Input {...describeField('name', error)} {...register('name')} autoComplete="off" />
      </FormField>
      <FormField id="requestType" label="Para" hint="No se puede cambiar después.">
        <Controller
          control={control}
          name="requestType"
          render={({ field }) => <SelectInput id="requestType" {...field} options={TYPE_OPTIONS} />}
        />
      </FormField>
    </FormDialog>
  );
}

const settingsSchema = z.object({
  name: nameSchema,
  isActive: z.boolean(),
  categoryIds: z.array(z.string()),
});

/** Everything about a form but its fields, which have versions. */
export function FormSettingsDialog({ form, onClose }: { form: FormSummary; onClose: () => void }) {
  const save = useUpdateForm(form.id);
  const categories = useCategories().data ?? [];
  const forms = useForms().data ?? [];
  const { register, control, handleSubmit, formState } = useForm<z.infer<typeof settingsSchema>>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      name: form.name,
      isActive: form.isActive,
      categoryIds: form.categories.map(({ id }) => id),
    },
  });
  const isActive = useWatch({ control, name: 'isActive' });
  const error = formState.errors.name?.message;
  const ownerOf = (categoryId: string) =>
    forms.find(
      ({ id, requestType, categories }) =>
        id !== form.id &&
        requestType === form.requestType &&
        categories.some((category) => category.id === categoryId),
    );
  // One that was archived later keeps its form.
  const options = [
    ...categories,
    ...form.categories.filter(({ id }) => !categories.some((category) => category.id === id)),
  ];
  return (
    <FormDialog
      title="Ajustes del formulario"
      description={
        form.isDefault
          ? 'Es el que se usa en las categorías que no tienen uno propio, así que siempre está activo.'
          : undefined
      }
      mutation={save}
      onSubmit={handleSubmit(({ categoryIds, ...values }) =>
        save.mutate(form.isDefault ? values : { ...values, categoryIds }, { onSuccess: onClose }),
      )}
      onClose={onClose}
    >
      <FormField id="name" label="Nombre" error={error}>
        <Input {...describeField('name', error)} {...register('name')} autoComplete="off" />
      </FormField>
      {!form.isDefault && (
        <>
          <label className="flex gap-2.5 text-sm">
            <Checkbox {...register('isActive')} />
            <span>
              <span className="block font-medium">Activo</span>
              <span className="text-muted-foreground">
                Al desactivarlo, sus categorías pasan al formulario por defecto.
              </span>
            </span>
          </label>
          {isActive && (
            <Controller
              control={control}
              name="categoryIds"
              render={({ field: { value, onChange } }) => (
                <fieldset className="space-y-2">
                  <legend className="pb-1 text-sm font-medium">Categorías que lo usan</legend>
                  {options.map(({ id, name }) => {
                    const owner = ownerOf(id);
                    return (
                      <label key={id} className="flex gap-2.5 text-sm">
                        <Checkbox
                          checked={value.includes(id)}
                          onChange={(event) =>
                            onChange(
                              event.target.checked
                                ? [...value, id]
                                : value.filter((item) => item !== id),
                            )
                          }
                        />
                        <span>
                          {name}
                          {owner && (
                            <span className="block text-xs text-muted-foreground">
                              Ahora usa «{owner.name}»
                            </span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </fieldset>
              )}
            />
          )}
        </>
      )}
    </FormDialog>
  );
}
