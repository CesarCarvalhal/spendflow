import { arrayMove } from '@dnd-kit/sortable';
import type { FieldType, FormField as Field } from '@spendflow/shared';
import { Plus, Trash2 } from 'lucide-react';
import { Checkbox } from '@/components/shared/checkbox';
import { FieldControl } from '@/components/shared/field-control';
import { describeField, FieldMessage, FormField } from '@/components/shared/form-field';
import { SelectInput } from '@/components/shared/select-input';
import { SortableList } from '@/components/shared/sortable-list';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { defaultCondition, type DraftField, hasOptions, newOption } from './form-draft';

interface Props {
  field: DraftField;
  errors: Record<string, string>;
  onChange: (changes: Partial<DraftField>) => void;
}

/** What `min` and `max` mean in each type. */
const LIMIT_LABELS: Partial<Record<FieldType, { min?: string; max: string }>> = {
  TEXT: { min: 'Mínimo de caracteres', max: 'Máximo de caracteres' },
  TEXTAREA: { min: 'Mínimo de caracteres', max: 'Máximo de caracteres' },
  NUMBER: { min: 'Valor mínimo', max: 'Valor máximo' },
  MONEY: { min: 'Importe mínimo (€)', max: 'Importe máximo (€)' },
  DATE: { min: 'Desde', max: 'Hasta' },
  MULTI_SELECT: { min: 'Mínimo de opciones', max: 'Máximo de opciones' },
  FILE: { max: 'Máximo de archivos' },
};

function Options({ field: { key, options }, errors, onChange }: Props) {
  const items = options.map((option) => ({ ...option, id: option.key }));
  const update = (optionKey: string, label: string) =>
    onChange({
      options: options.map((item) => (item.key === optionKey ? { ...item, label } : item)),
    });
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm leading-none font-medium">Opciones</legend>
      <SortableList
        items={items}
        labelOf={({ label }) => label || 'la opción sin texto'}
        onMove={(from, to) => onChange({ options: arrayMove(options, from, to) })}
        className="space-y-2 pt-1"
      >
        {(option, handle, index) => {
          const id = `${key}-${option.key}`;
          const error = errors[`options.${index}.label`];
          return (
            <>
              <div className="flex gap-1">
                {handle}
                <Input
                  {...describeField(id, error)}
                  aria-label={`Opción ${index + 1}`}
                  value={option.label}
                  onChange={(event) => update(option.key, event.target.value)}
                  autoComplete="off"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Quitar la opción ${index + 1}`}
                  onClick={() =>
                    onChange({ options: options.filter(({ key }) => key !== option.key) })
                  }
                >
                  <Trash2 />
                </Button>
              </div>
              <FieldMessage id={id} error={error} />
            </>
          );
        }}
      </SortableList>
      <FieldMessage id={`${key}-options`} error={errors.options} />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChange({ options: [...options, newOption()] })}
      >
        <Plus /> Añadir opción
      </Button>
    </fieldset>
  );
}

function Condition({
  field: { key, visibleWhen },
  sources,
  errors,
  onChange,
}: Props & { sources: DraftField[] }) {
  const source = sources.find((item) => item.key === visibleWhen?.field);
  const error = Object.entries(errors).find(([path]) => path.startsWith('visibleWhen'))?.[1];
  const id = `${key}-condition`;
  const change = (changes: Partial<NonNullable<Field['visibleWhen']>>) =>
    visibleWhen && onChange({ visibleWhen: { ...visibleWhen, ...changes } });
  if (sources.length === 0 && !visibleWhen) {
    return (
      <p className="text-xs text-pretty text-muted-foreground">
        Para mostrarlo solo a veces, pon antes una lista, varias opciones o una casilla.
      </p>
    );
  }
  return (
    <FormField id={id} label="Cuándo se muestra" error={error}>
      <div className="space-y-2">
        <SelectInput
          id={id}
          value={visibleWhen?.field ?? ''}
          options={sources.map((item) => ({
            id: item.key,
            name: `Según «${item.label || 'Sin etiqueta'}»`,
          }))}
          emptyLabel="Siempre"
          placeholder="Elige un campo"
          error={error}
          onChange={(chosen) => {
            const next = sources.find((item) => item.key === chosen);
            onChange({ visibleWhen: next ? defaultCondition(next) : null });
          }}
        />
        {visibleWhen && source?.type === 'BOOLEAN' && (
          <SelectInput
            id={`${id}-value`}
            label="Respuesta que lo muestra"
            value={String(visibleWhen.value)}
            options={[
              { id: 'true', name: 'si está marcada' },
              { id: 'false', name: 'si no está marcada' },
            ]}
            onChange={(value) => change({ operator: 'EQUALS', value: value === 'true' })}
          />
        )}
        {visibleWhen && source && hasOptions(source.type) && (
          <div className="grid gap-2 sm:grid-cols-2">
            <SelectInput
              id={`${id}-operator`}
              label="Comparación"
              value={visibleWhen.operator}
              options={
                source.type === 'SELECT'
                  ? [
                      { id: 'EQUALS', name: 'si es' },
                      { id: 'NOT_EQUALS', name: 'si no es' },
                    ]
                  : [{ id: 'CONTAINS', name: 'si incluye' }]
              }
              onChange={(operator) =>
                change({ operator: operator as NonNullable<Field['visibleWhen']>['operator'] })
              }
            />
            <SelectInput
              id={`${id}-value`}
              label="Opción"
              value={typeof visibleWhen.value === 'string' ? visibleWhen.value : ''}
              options={source.options.map((option) => ({
                id: option.key,
                name: option.label || 'Sin texto',
              }))}
              onChange={(value) => change({ value })}
            />
          </div>
        )}
      </div>
    </FormField>
  );
}

function Limits({ field, errors, onChange }: Props) {
  const { key, type } = field;
  const labels = LIMIT_LABELS[type];
  if (!labels) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {(['min', 'max'] as const).map((side) => {
        const label = labels[side];
        const error = errors[`validation.${side}`];
        const id = `${key}-${side}`;
        return (
          label && (
            <FormField key={side} id={id} label={`${label} (opcional)`} error={error}>
              <Input
                {...describeField(id, error)}
                type={type === 'DATE' ? 'date' : 'text'}
                inputMode={type === 'NUMBER' || type === 'MONEY' ? 'decimal' : 'numeric'}
                autoComplete="off"
                value={field[side]}
                onChange={(event) => onChange({ [side]: event.target.value })}
              />
            </FormField>
          )
        );
      })}
    </div>
  );
}

/** Everything that can be changed in a field. Its type is chosen when it is added. */
export function FieldEditor(props: Props & { sources: DraftField[] }) {
  const { field, errors, onChange } = props;
  const { key, type } = field;
  return (
    <div className="space-y-5">
      <FormField id={`${key}-label`} label="Etiqueta" error={errors.label}>
        <Input
          {...describeField(`${key}-label`, errors.label)}
          value={field.label}
          onChange={(event) => onChange({ label: event.target.value })}
          autoComplete="off"
        />
      </FormField>
      <FormField
        id={`${key}-description`}
        label="Ayuda (opcional)"
        error={errors.description}
        hint="Aparece debajo del campo."
      >
        <Input
          {...describeField(`${key}-description`, errors.description)}
          value={field.description}
          onChange={(event) => onChange({ description: event.target.value })}
          autoComplete="off"
        />
      </FormField>
      <label className="flex gap-2.5 text-sm font-medium">
        <Checkbox
          checked={field.required}
          onChange={(event) => onChange({ required: event.target.checked })}
        />
        {type === 'BOOLEAN' ? 'Hay que marcarla para enviar' : 'Obligatorio'}
      </label>
      {hasOptions(type) && <Options {...props} />}
      <Limits {...props} />
      {type !== 'FILE' && (
        <FieldControl
          id={`${key}-default`}
          field={{
            key,
            type,
            label: type === 'BOOLEAN' ? 'Marcada por defecto' : 'Valor por defecto',
            description: null,
            required: type === 'BOOLEAN',
            defaultValue: null,
            options: field.options.map((option) => ({
              ...option,
              label: option.label || 'Sin texto',
            })),
            validation: null,
            visibleWhen: null,
          }}
          error={errors.defaultValue}
          value={field.defaultValue}
          onChange={(defaultValue) => onChange({ defaultValue })}
        />
      )}
      <Condition {...props} />
    </div>
  );
}
