import { zodResolver } from '@hookform/resolvers/zod';
import { Paperclip, Upload, X } from 'lucide-react';
import { type ReactNode, useRef } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { Panel } from '@/components/shared/panel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  useBudgets,
  useCategories,
  useRequests,
  useSaveRequest,
  useSession,
} from '@/lib/api/hooks';
import type { Ref, RequestDetail, RequestType } from '@/lib/api/types';
import { formatFileSize, formatMoney, formatRequestNumber, parseMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  FILE_EXTENSIONS,
  type RequestFormResult,
  type RequestFormValues,
  requestSchema,
  toFormValues,
  toRequestInput,
} from './request-schema';

const NONE = 'none';

function FormField({
  id,
  label,
  error,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('min-w-0 space-y-2', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-message`} className="text-sm text-destructive">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-message`} className="text-xs text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

const describe = (id: string, error?: string) => ({
  id,
  'aria-invalid': Boolean(error),
  'aria-describedby': `${id}-message`,
});

function BudgetSummary({ teamId, amount }: { teamId: string; amount: string }) {
  const budget = useBudgets().data?.find(({ team }) => team.id === teamId);
  if (!budget) return null;
  const amountMinor = parseMoney(amount) ?? 0;
  const remaining = budget.availableMinor - amountMinor;
  return (
    <Panel title={`Presupuesto de ${budget.team.name}`}>
      <dl className="space-y-3 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Disponible</dt>
          <dd className="font-medium tabular-nums">{formatMoney(budget.availableMinor)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Esta solicitud</dt>
          <dd className="font-medium tabular-nums">{formatMoney(amountMinor)}</dd>
        </div>
        <div className="flex justify-between gap-3 border-t pt-3">
          <dt className="text-muted-foreground">Quedarían</dt>
          <dd className={cn('font-medium tabular-nums', remaining < 0 && 'text-destructive')}>
            {formatMoney(remaining)}
          </dd>
        </div>
      </dl>
      <p className="mt-4 text-xs text-pretty text-muted-foreground">
        {remaining < 0
          ? 'No alcanza. Puedes enviarla, pero finanzas tendrá que autorizar el exceso.'
          : 'Una solicitud pendiente no reserva dinero: solo cuenta cuando se aprueba.'}
      </p>
    </Panel>
  );
}

export function RequestForm({
  type,
  request,
}: {
  type: RequestType;
  request: RequestDetail | null;
}) {
  const { teams } = useSession();
  const categories = useCategories();
  const purchases = useRequests({
    type: 'PURCHASE',
    status: 'APPROVED',
    mine: true,
    pageSize: 100,
  });
  const save = useSaveRequest();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const {
    control,
    register,
    handleSubmit,
    getValues,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<RequestFormValues, unknown, RequestFormResult>({
    resolver: zodResolver(requestSchema(type, true)),
    defaultValues: toFormValues(request, teams[0]?.id ?? ''),
  });
  const [teamId, amount, attachments] = useWatch({
    control,
    name: ['teamId', 'amount', 'attachments'],
  });
  const linkable = (purchases.data?.items ?? []).filter(({ team }) => team.id === teamId);

  const store = (values: RequestFormResult, submit: boolean) =>
    save.mutate(
      { id: request?.id ?? null, input: toRequestInput(type, values), submit },
      { onSuccess: ({ id }) => void navigate(`/requests/${id}`) },
    );

  const saveDraft = () => {
    clearErrors();
    const result = requestSchema(type, false).safeParse(getValues());
    if (result.success) {
      store(result.data, false);
      return;
    }
    result.error.issues.forEach(({ path, message }, index) =>
      setError(path[0] as keyof RequestFormValues, { message }, { shouldFocus: index === 0 }),
    );
  };

  const addFiles = (files: FileList | null) => {
    const added = Array.from(files ?? [], ({ name, size }) => ({
      fileName: name,
      sizeBytes: size,
    }));
    setValue('attachments', [...attachments, ...added], { shouldValidate: true });
    if (fileInput.current) fileInput.current.value = '';
  };

  const attachmentsError =
    errors.attachments?.message ??
    errors.attachments
      ?.map?.((file) => file?.fileName?.message ?? file?.sizeBytes?.message)
      .find(Boolean);

  const selectField = (
    name: 'categoryId' | 'teamId',
    placeholder: string,
    options: Ref[] | undefined,
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Select
          value={field.value}
          onValueChange={(value) => {
            field.onChange(value);
            if (name === 'teamId') setValue('purchaseId', '');
          }}
        >
          <SelectTrigger
            ref={field.ref}
            onBlur={field.onBlur}
            {...describe(name, errors[name]?.message)}
            className="w-full"
          >
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent position="popper">
            {options?.map(({ id, name: label }) => (
              <SelectItem key={id} value={id}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  );

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit((values) => store(values, true))(event)}
      className="grid items-start gap-4 lg:grid-cols-[1.8fr_1fr]"
    >
      <div className="min-w-0 space-y-4">
        <Panel title={type === 'PURCHASE' ? 'Qué necesitas' : 'Qué has pagado'}>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              id="title"
              label="Título"
              error={errors.title?.message}
              className="sm:col-span-2"
            >
              <Input
                {...register('title')}
                {...describe('title', errors.title?.message)}
                placeholder={type === 'PURCHASE' ? 'Portátil para desarrollo' : 'Tren a Valencia'}
              />
            </FormField>
            <FormField id="categoryId" label="Categoría" error={errors.categoryId?.message}>
              {selectField('categoryId', 'Elige una categoría', categories.data)}
            </FormField>
            <FormField id="teamId" label="Equipo" error={errors.teamId?.message}>
              {selectField('teamId', 'Elige un equipo', teams)}
            </FormField>
            <FormField
              id="description"
              label="Descripción (opcional)"
              error={errors.description?.message}
              hint="Ayuda a quien aprueba a decidir sin preguntarte."
              className="sm:col-span-2"
            >
              <Textarea
                {...register('description')}
                {...describe('description', errors.description?.message)}
                rows={3}
              />
            </FormField>
          </div>
        </Panel>
        <Panel title="Importe y proveedor">
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              id="amount"
              label="Importe"
              error={errors.amount?.message}
              hint="En euros, con impuestos incluidos."
            >
              <Input
                {...register('amount')}
                {...describe('amount', errors.amount?.message)}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0,00"
                className="tabular-nums"
              />
            </FormField>
            <FormField
              id="spendDate"
              label={type === 'PURCHASE' ? 'Fecha prevista de compra' : 'Fecha del gasto'}
              error={errors.spendDate?.message}
            >
              <Input
                type="date"
                {...register('spendDate')}
                {...describe('spendDate', errors.spendDate?.message)}
              />
            </FormField>
            <FormField
              id="supplier"
              label="Proveedor"
              error={errors.supplier?.message}
              className="sm:col-span-2"
            >
              <Input
                {...register('supplier')}
                {...describe('supplier', errors.supplier?.message)}
              />
            </FormField>
            {type === 'EXPENSE' && (
              <FormField
                id="purchaseId"
                label="Compra aprobada (opcional)"
                hint="Vincúlalo si este gasto corresponde a una compra ya aprobada. Así no cuenta dos veces."
                className="sm:col-span-2"
              >
                <Controller
                  control={control}
                  name="purchaseId"
                  render={({ field }) => (
                    <Select
                      value={field.value || NONE}
                      onValueChange={(value) => field.onChange(value === NONE ? '' : value)}
                    >
                      <SelectTrigger
                        ref={field.ref}
                        onBlur={field.onBlur}
                        {...describe('purchaseId')}
                        className="w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectItem value={NONE}>Sin compra previa</SelectItem>
                        {linkable.map((purchase) => (
                          <SelectItem key={purchase.id} value={purchase.id}>
                            {formatRequestNumber(purchase.number)} · {purchase.title} ·{' '}
                            {formatMoney(purchase.amountMinor)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>
            )}
          </div>
        </Panel>
        <Panel title="Documentos">
          <div className="space-y-3">
            {attachments.length > 0 && (
              <ul className="space-y-2">
                {attachments.map((file, index) => (
                  <li
                    key={`${file.fileName}-${index}`}
                    className="flex items-center gap-2.5 rounded-lg border px-3 py-1.5 text-sm"
                  >
                    <Paperclip aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{file.fileName}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatFileSize(file.sizeBytes)}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Quitar ${file.fileName}`}
                      onClick={() =>
                        setValue(
                          'attachments',
                          attachments.filter((_, position) => position !== index),
                          { shouldValidate: true },
                        )
                      }
                    >
                      <X aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              aria-label="Adjuntar documentos"
              accept={FILE_EXTENSIONS.map((extension) => `.${extension}`).join(',')}
              onChange={(event) => addFiles(event.target.files)}
            />
            <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
              <Upload aria-hidden />
              Adjuntar documento
            </Button>
            {attachmentsError ? (
              <p role="alert" className="text-sm text-destructive">
                {attachmentsError}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                PDF, JPG, PNG o WebP. Hasta 10 archivos de 10 MB.
              </p>
            )}
          </div>
        </Panel>
      </div>
      <div className="min-w-0 space-y-4 lg:sticky lg:top-0">
        <BudgetSummary teamId={teamId} amount={amount} />
        <div className="grid gap-2">
          {save.isError && (
            <p role="alert" className="text-sm text-destructive">
              No se ha podido guardar. Inténtalo de nuevo.
            </p>
          )}
          <Button type="submit" size="lg" disabled={save.isPending}>
            {save.isPending ? 'Guardando…' : 'Enviar a aprobación'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={save.isPending}
            onClick={saveDraft}
          >
            {request?.status === 'RETURNED' ? 'Guardar sin enviar' : 'Guardar borrador'}
          </Button>
          <Button asChild variant="ghost" size="lg">
            <Link to={request ? `/requests/${request.id}` : '/requests'}>Descartar cambios</Link>
          </Button>
        </div>
      </div>
    </form>
  );
}
