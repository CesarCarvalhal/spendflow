import { Controller, type UseFormReturn, useWatch } from 'react-hook-form';
import { describeField, FormField } from '@/components/shared/form-field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useCategories, useRequests, useSession } from '@/lib/api/hooks';
import type { RequestDetail, RequestType } from '@/lib/api/types';
import { formatMoney, formatRequestNumber } from '@/lib/format';
import { TYPE_LABELS } from '@/lib/labels';
import type { RequestFormContext, RequestFormValues } from './request-schema';

export type RequestFormApi = UseFormReturn<
  RequestFormValues,
  RequestFormContext,
  RequestFormValues
>;

const NONE = 'none';

function SelectField({
  form,
  name,
  placeholder,
  options,
  onChange,
}: {
  form: RequestFormApi;
  name: 'categoryId' | 'teamId' | 'purchaseId';
  placeholder?: string;
  options: { id: string; name: string }[];
  onChange?: () => void;
}) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <Select
          value={field.value}
          onValueChange={(value) => {
            field.onChange(value);
            onChange?.();
          }}
          // Opening the list moves the focus away: validate when it closes instead.
          onOpenChange={(open) => !open && field.onBlur()}
        >
          <SelectTrigger
            ref={field.ref}
            {...describeField(name, fieldState.error?.message)}
            className="w-full"
          >
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent position="popper">
            {options.map(({ id, name: label }) => (
              <SelectItem key={id} value={id}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  );
}

const TYPE_HELP: Record<RequestType, string> = {
  PURCHASE: 'Todavía no has gastado nada y necesitas aprobación.',
  EXPENSE: 'Ya lo has pagado y quieres justificarlo.',
};

export function TypeAndCategory({
  form,
  type,
  onTypeChange,
  request,
}: {
  form: RequestFormApi;
  type: RequestType;
  /** Missing once saved: from then on the type cannot change. */
  onTypeChange?: (type: RequestType) => void;
  request: RequestDetail | null;
}) {
  const categories = useCategories().data ?? [];
  const categoryId = useWatch({ control: form.control, name: 'categoryId' });
  const mayLoseAnswers =
    request !== null && request.formVersion.fields.length > 0 && categoryId !== request.category.id;
  // An archived category stays visible in the draft that already used it.
  const options =
    !request || categories.some(({ id }) => id === request.category.id)
      ? categories
      : [request.category, ...categories];
  return (
    <div className="space-y-6">
      <fieldset className="space-y-3">
        <legend className="text-sm leading-none font-medium">Tipo de solicitud</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {(['PURCHASE', 'EXPENSE'] as const).map((option) => (
            <label
              key={option}
              className="flex gap-3 rounded-lg border p-4 has-checked:border-primary has-checked:bg-primary/4 has-disabled:opacity-60 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input
                type="radio"
                name="type"
                checked={type === option}
                disabled={!onTypeChange}
                onChange={() => onTypeChange?.(option)}
                className="mt-0.5 size-4 shrink-0 accent-primary outline-none"
              />
              <span className="text-sm">
                <span className="block font-medium">{TYPE_LABELS[option]}</span>
                <span className="text-muted-foreground">{TYPE_HELP[option]}</span>
              </span>
            </label>
          ))}
        </div>
        {!onTypeChange && (
          <p className="text-xs text-muted-foreground">
            El tipo no se puede cambiar después de guardar.
          </p>
        )}
      </fieldset>
      <FormField
        id="categoryId"
        label="Categoría"
        error={form.formState.errors.categoryId?.message}
        hint={
          mayLoseAnswers
            ? 'Al cambiarla cambia el formulario: solo se conservan los detalles que también existan en el nuevo.'
            : 'Decide qué detalles te pediremos después.'
        }
        className="sm:max-w-sm"
      >
        <SelectField
          form={form}
          name="categoryId"
          placeholder="Elige una categoría"
          options={options}
        />
      </FormField>
    </div>
  );
}

function PurchaseField({ form, request }: { form: RequestFormApi; request: RequestDetail | null }) {
  const teamId = useWatch({ control: form.control, name: 'teamId' });
  const purchases = useRequests({ type: 'PURCHASE', status: 'APPROVED', teamId, pageSize: 100 });
  const found = (purchases.data?.items ?? []).map(({ id, number, title, amountMinor }) => ({
    id,
    name: `${formatRequestNumber(number)} · ${title} · ${formatMoney(amountMinor)}`,
  }));
  const linked = request?.purchase;
  // The one already linked may have been closed since then.
  const missing =
    linked && request.team.id === teamId && !found.some(({ id }) => id === linked.id)
      ? [{ id: linked.id, name: `${formatRequestNumber(linked.number)} · ${linked.title}` }]
      : [];
  return (
    <FormField
      id="purchaseId"
      label="Compra aprobada (opcional)"
      error={form.formState.errors.purchaseId?.message}
      hint="Vincúlalo si este gasto corresponde a una compra ya aprobada. Así no cuenta dos veces."
      className="sm:col-span-2"
    >
      <Controller
        control={form.control}
        name="purchaseId"
        render={({ field, fieldState }) => (
          <Select
            value={field.value || NONE}
            onValueChange={(value) => field.onChange(value === NONE ? '' : value)}
            onOpenChange={(open) => !open && field.onBlur()}
          >
            <SelectTrigger
              ref={field.ref}
              {...describeField('purchaseId', fieldState.error?.message)}
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value={NONE}>Sin compra previa</SelectItem>
              {[...missing, ...found].map(({ id, name }) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
    </FormField>
  );
}

export function MainFields({
  form,
  type,
  request,
}: {
  form: RequestFormApi;
  type: RequestType;
  request: RequestDetail | null;
}) {
  const { teams } = useSession();
  const { register, formState } = form;
  const messageOf = (name: Exclude<keyof RequestFormValues, 'customValues'>) =>
    formState.errors[name]?.message;
  const text = (name: 'title' | 'description' | 'supplier' | 'amount' | 'spendDate') => ({
    ...register(name),
    ...describeField(name, messageOf(name)),
  });
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <FormField id="title" label="Título" error={messageOf('title')} className="sm:col-span-2">
        <Input
          {...text('title')}
          placeholder={type === 'PURCHASE' ? 'Portátil para desarrollo' : 'Tren a Valencia'}
        />
      </FormField>
      <FormField
        id="amount"
        label="Importe"
        error={messageOf('amount')}
        hint="En euros, con impuestos incluidos."
      >
        <Input
          {...text('amount')}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          className="tabular-nums"
        />
      </FormField>
      <FormField
        id="spendDate"
        label={type === 'PURCHASE' ? 'Fecha prevista de compra' : 'Fecha del gasto'}
        error={messageOf('spendDate')}
      >
        <Input type="date" {...text('spendDate')} />
      </FormField>
      <FormField id="supplier" label="Proveedor" error={messageOf('supplier')}>
        <Input {...text('supplier')} />
      </FormField>
      <FormField id="teamId" label="Equipo" error={messageOf('teamId')}>
        <SelectField
          form={form}
          name="teamId"
          placeholder="Elige un equipo"
          options={teams}
          onChange={() => form.setValue('purchaseId', '')}
        />
      </FormField>
      {type === 'EXPENSE' && <PurchaseField form={form} request={request} />}
      <FormField
        id="description"
        label="Descripción (opcional)"
        error={messageOf('description')}
        hint="Ayuda a quien aprueba a decidir sin preguntarte."
        className="sm:col-span-2"
      >
        <Textarea {...text('description')} rows={3} />
      </FormField>
    </div>
  );
}
