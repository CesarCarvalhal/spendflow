import type { FormField as Field } from '@spendflow/shared';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { FieldInput } from '@/lib/field-values';
import { Checkbox } from './checkbox';
import { describeField, FieldMessage, FormField } from './form-field';
import { SelectInput } from './select-input';

interface ControlProps {
  id: string;
  field: Field;
  error?: string;
  ref?: (element: HTMLElement | null) => void;
  value: FieldInput | undefined;
  onChange: (value: FieldInput) => void;
  onBlur?: () => void;
}

const INPUT_PROPS: Partial<Record<Field['type'], React.ComponentProps<'input'>>> = {
  DATE: { type: 'date' },
  NUMBER: { inputMode: 'decimal', autoComplete: 'off' },
  MONEY: { inputMode: 'decimal', autoComplete: 'off', placeholder: '0,00' },
};
const WIDE: Field['type'][] = ['TEXTAREA', 'MULTI_SELECT', 'BOOLEAN', 'FILE'];

/** For the grid of two columns where the fields go. */
export const fieldWidth = ({ type }: Field) => (WIDE.includes(type) ? 'sm:col-span-2' : undefined);

export const fieldLabel = ({ label, required }: Field) =>
  required ? label : `${label} (opcional)`;

/** Text, number, money, date and list: one control with one label. */
export function SimpleControl({ id, field, error, ref, value, onChange, onBlur }: ControlProps) {
  const text = typeof value === 'string' ? value : '';
  if (field.type === 'SELECT') {
    return (
      <SelectInput
        id={id}
        ref={ref}
        value={text}
        options={(field.options ?? []).map(({ key, label }) => ({ id: key, name: label }))}
        // An optional answer can be taken back.
        emptyLabel={field.required ? undefined : 'Sin elegir'}
        error={error}
        onChange={onChange}
        onBlur={onBlur}
      />
    );
  }
  const props = { ref, value: text, onBlur, ...describeField(id, error) };
  if (field.type === 'TEXTAREA') {
    return <Textarea {...props} rows={3} onChange={(event) => onChange(event.target.value)} />;
  }
  return (
    <Input
      {...INPUT_PROPS[field.type]}
      {...props}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function CheckboxField({ id, field, error, ref, value, onChange, onBlur }: ControlProps) {
  return (
    <div className="space-y-2">
      <label className="flex gap-2.5 text-sm font-medium">
        <Checkbox
          ref={ref}
          checked={value === true}
          onChange={(event) => onChange(event.target.checked)}
          onBlur={onBlur}
          {...describeField(id, error)}
        />
        {field.label}
      </label>
      <FieldMessage id={id} error={error} hint={field.description} />
    </div>
  );
}

function CheckboxGroup({ id, field, error, ref, value, onChange, onBlur }: ControlProps) {
  const chosen = Array.isArray(value) ? value : [];
  return (
    <fieldset aria-describedby={`${id}-message`} className="space-y-2">
      <legend className="text-sm leading-none font-medium">{fieldLabel(field)}</legend>
      <div className="space-y-2 pt-1">
        {field.options?.map((option, index) => (
          <label key={option.key} className="flex gap-2.5 text-sm">
            <Checkbox
              ref={index === 0 ? ref : undefined}
              checked={chosen.includes(option.key)}
              aria-invalid={Boolean(error)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...chosen, option.key]
                    : chosen.filter((key) => key !== option.key),
                )
              }
              onBlur={onBlur}
            />
            {option.label}
          </label>
        ))}
      </div>
      <FieldMessage id={id} error={error} hint={field.description} />
    </fieldset>
  );
}

/** Any custom field but files, with its label, help and error. */
export function FieldControl(props: ControlProps) {
  const { id, field, error } = props;
  if (field.type === 'BOOLEAN') return <CheckboxField {...props} />;
  if (field.type === 'MULTI_SELECT') return <CheckboxGroup {...props} />;
  return (
    <FormField id={id} label={fieldLabel(field)} error={error} hint={field.description}>
      <SimpleControl {...props} />
    </FormField>
  );
}
