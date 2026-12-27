import { zodResolver } from '@hookform/resolvers/zod';
import { ListChecks, Plus, Trash2 } from 'lucide-react';
import { type ReactNode } from 'react';
import {
  Controller,
  type FieldPath,
  useFieldArray,
  useForm,
  type UseFormReturn,
  useWatch,
} from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { Checkbox } from '@/components/shared/checkbox';
import { FormError } from '@/components/shared/form-error';
import { describeField, FieldMessage, FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { SelectInput, type SelectOption } from '@/components/shared/select-input';
import { SortableList } from '@/components/shared/sortable-list';
import { EmptyState, QueryState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/client';
import {
  useApprovalRules,
  useCategories,
  useOrganizationUsers,
  useSaveApprovalRule,
  useTeams,
} from '@/lib/api/hooks';
import type { ApprovalRule } from '@/lib/api/types';
import { STEP_LABELS, TYPE_LABELS } from '@/lib/labels';
import {
  MAX_STEPS,
  ruleSchema,
  type RuleValues,
  toRuleInput,
  toRuleValues,
} from './approval-rule-schema';
import { DecidersNotice } from './deciders-notice';

type RuleForm = UseFormReturn<RuleValues>;

const STEP_OPTIONS = Object.entries(STEP_LABELS).map(([id, name]) => ({ id, name }));
const TYPE_OPTIONS = Object.entries(TYPE_LABELS).map(([id, name]) => ({ id, name }));
const SERVER_MESSAGES: Record<string, string> = {
  notAvailable: 'Ya no se puede usar. Elige otra opción o desactiva la regla.',
  duplicate: 'Ya decide otro paso.',
};

/** What the rule already uses stays in the list, even if it cannot be chosen any more. */
const withCurrent = (options: SelectOption[], current: SelectOption | null | undefined) =>
  current && !options.some(({ id }) => id === current.id) ? [current, ...options] : options;

function Select({
  form,
  name,
  label,
  ...props
}: {
  form: RuleForm;
  name:
    'requestType' | 'teamId' | 'categoryId' | `steps.${number}.type` | `steps.${number}.assigneeId`;
  options: SelectOption[];
  emptyLabel?: string;
  placeholder?: string;
  label?: string;
}) {
  return (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <SelectInput
          id={name}
          {...field}
          {...props}
          label={label}
          error={fieldState.error?.message}
        />
      )}
    />
  );
}

function Conditions({ form, rule }: { form: RuleForm; rule: ApprovalRule | null }) {
  const teams = useTeams().data ?? [];
  const categories = useCategories().data ?? [];
  const { errors } = form.formState;
  return (
    <Panel title="Cuándo se aplica">
      <p className="mb-5 text-sm text-muted-foreground">
        Tiene que cumplirse todo lo que elijas. Lo que dejes sin elegir no cuenta.
      </p>
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="requestType" label="Tipo">
          <Select
            form={form}
            name="requestType"
            options={TYPE_OPTIONS}
            emptyLabel="Compras y gastos"
          />
        </FormField>
        <FormField
          id="amount"
          label="Importe superior a (€)"
          error={errors.amount?.message}
          hint="Sin contar el importe exacto. Vacío, cualquiera."
        >
          <Input
            {...describeField('amount', errors.amount?.message)}
            {...form.register('amount')}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
          />
        </FormField>
        <FormField id="teamId" label="Equipo" error={errors.teamId?.message}>
          <Select
            form={form}
            name="teamId"
            options={withCurrent(teams, rule?.team)}
            emptyLabel="Cualquier equipo"
          />
        </FormField>
        <FormField id="categoryId" label="Categoría" error={errors.categoryId?.message}>
          <Select
            form={form}
            name="categoryId"
            options={withCurrent(categories, rule?.category)}
            emptyLabel="Cualquier categoría"
          />
        </FormField>
      </div>
    </Panel>
  );
}

function StepRow({
  form,
  rule,
  index,
  handle,
  onRemove,
}: {
  form: RuleForm;
  rule: ApprovalRule | null;
  index: number;
  handle: ReactNode;
  onRemove?: () => void;
}) {
  const users = useOrganizationUsers().data ?? [];
  const step = useWatch({ control: form.control, name: `steps.${index}` });
  const people = users.filter(({ status, role }) => status === 'ACTIVE' && role !== 'EMPLOYEE');
  const current = rule?.steps.find(({ assignee }) => assignee?.id === step.assigneeId)?.assignee;
  const name = `steps.${index}.assigneeId` as const;
  const errors = form.formState.errors.steps?.[index];
  return (
    <div className="flex gap-2 p-2">
      {handle}
      <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Select
            form={form}
            name={`steps.${index}.type`}
            label={`Quién decide el paso ${index + 1}`}
            options={STEP_OPTIONS}
          />
          <FieldMessage id={`steps.${index}.type`} error={errors?.type?.message} />
        </div>
        {step.type === 'SPECIFIC_USER' && (
          <div className="min-w-0 space-y-2">
            <Select
              form={form}
              name={name}
              label={`Persona del paso ${index + 1}`}
              placeholder="Elige a la persona"
              options={withCurrent(people, current)}
            />
            <FieldMessage id={name} error={errors?.assigneeId?.message} />
          </div>
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`Quitar el paso ${index + 1}`}
        disabled={!onRemove}
        onClick={onRemove}
      >
        <Trash2 />
      </Button>
    </div>
  );
}

function Steps({ form, rule }: { form: RuleForm; rule: ApprovalRule | null }) {
  const { fields, append, remove, move } = useFieldArray({ control: form.control, name: 'steps' });
  const { steps } = form.formState.errors;
  return (
    <Panel title="Quién aprueba">
      <p className="mb-4 text-sm text-muted-foreground">
        Deciden en este orden. El responsable es el del equipo de cada solicitud.
      </p>
      <SortableList
        items={fields}
        labelOf={(item) => `el paso ${fields.findIndex(({ id }) => id === item.id) + 1}`}
        onMove={move}
        className="space-y-2"
        itemClassName="rounded-lg border"
      >
        {(_, handle, index) => (
          <StepRow
            form={form}
            rule={rule}
            index={index}
            handle={handle}
            onRemove={fields.length > 1 ? () => remove(index) : undefined}
          />
        )}
      </SortableList>
      <FieldMessage id="steps" error={steps?.root?.message ?? steps?.message} />
      <Button
        type="button"
        variant="outline"
        className="mt-3"
        disabled={fields.length >= MAX_STEPS}
        onClick={() => {
          // The other two appear at most once.
          const hasFinance = form.getValues('steps').some(({ type }) => type === 'FINANCE');
          append({ type: hasFinance ? 'SPECIFIC_USER' : 'FINANCE', assigneeId: '' });
        }}
      >
        <Plus /> Añadir paso
      </Button>
    </Panel>
  );
}

function RuleEditor({ rule }: { rule: ApprovalRule | null }) {
  const navigate = useNavigate();
  const save = useSaveApprovalRule(rule?.id);
  const form = useForm<RuleValues>({
    resolver: zodResolver(ruleSchema),
    defaultValues: toRuleValues(rule),
  });
  const { errors } = form.formState;
  const fieldErrors = save.error instanceof ApiError ? save.error.fields : [];
  const submit = form.handleSubmit((values) =>
    save.mutate(toRuleInput(values), {
      onSuccess: () => void navigate('/settings/approval-rules'),
      onError: (error) => {
        if (!(error instanceof ApiError)) return;
        for (const { path, code } of error.fields) {
          form.setError(path as FieldPath<RuleValues>, {
            message: SERVER_MESSAGES[code] ?? 'Revisa este dato.',
          });
        }
      },
    }),
  );
  return (
    <form noValidate className="max-w-3xl space-y-4" onSubmit={(event) => void submit(event)}>
      <PageHeader
        title={rule ? rule.name : 'Nueva regla'}
        description={
          rule?.isDefault
            ? 'Se aplica cuando no coincide ninguna otra, así que siempre está activa.'
            : 'Las solicitudes ya enviadas no cambian.'
        }
      />
      <DecidersNotice />
      <Panel title="Datos">
        <div className="space-y-5">
          <FormField id="name" label="Nombre" error={errors.name?.message} className="max-w-md">
            <Input
              {...describeField('name', errors.name?.message)}
              {...form.register('name')}
              autoComplete="off"
            />
          </FormField>
          {!rule?.isDefault && (
            <label className="flex gap-2.5 text-sm font-medium">
              <Checkbox {...form.register('isActive')} />
              Activa
            </label>
          )}
        </div>
      </Panel>
      {!rule?.isDefault && <Conditions form={form} rule={rule} />}
      <Steps form={form} rule={rule} />
      {fieldErrors.length === 0 && <FormError error={save.error} />}
      <div className="flex justify-end gap-2">
        <Button asChild variant="outline" size="lg">
          <Link to="/settings/approval-rules">Volver</Link>
        </Button>
        <Button type="submit" size="lg" disabled={save.isPending}>
          {save.isPending ? 'Guardando…' : rule ? 'Guardar regla' : 'Crear regla'}
        </Button>
      </div>
    </form>
  );
}

export function NewApprovalRulePage() {
  return <RuleEditor rule={null} />;
}

export function ApprovalRulePage() {
  const { id } = useParams();
  return (
    <QueryState query={useApprovalRules()}>
      {(rules) => {
        const rule = rules.find((item) => item.id === id);
        if (rule) return <RuleEditor key={rule.id} rule={rule} />;
        return (
          <EmptyState
            icon={ListChecks}
            wholePage
            title="No encontramos esta regla"
            description="Puede que ya no exista."
            action={
              <Button asChild variant="outline">
                <Link to="/settings/approval-rules">Ver reglas</Link>
              </Button>
            }
          />
        );
      }}
    </QueryState>
  );
}
