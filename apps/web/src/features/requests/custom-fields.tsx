import { type FormField as Field, maxFilesOf, visibleFields } from '@spendflow/shared';
import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormClearErrors,
  useWatch,
} from 'react-hook-form';
import { describeField, FieldMessage, FormField } from '@/components/shared/form-field';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { RequestDetail } from '@/lib/api/types';
import { AttachmentField } from './attachments';
import { type FieldInput, fromInputs } from './field-values';
import type { RequestFormValues } from './request-schema';

interface ControlProps {
  ref: (element: HTMLElement | null) => void;
  value: FieldInput | undefined;
  onChange: (value: FieldInput) => void;
  onBlur: () => void;
}

const checkboxClass =
  'mt-0.5 size-4 shrink-0 accent-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50';
const INPUT_PROPS: Partial<Record<Field['type'], React.ComponentProps<'input'>>> = {
  DATE: { type: 'date' },
  NUMBER: { inputMode: 'decimal', autoComplete: 'off' },
  MONEY: { inputMode: 'decimal', autoComplete: 'off', placeholder: '0,00' },
};

/** Text, number, money, date and list: one control with one label. */
function SimpleControl({
  id,
  field,
  error,
  control: { ref, value, onChange, onBlur },
}: {
  id: string;
  field: Field;
  error?: string;
  control: ControlProps;
}) {
  const text = typeof value === 'string' ? value : '';
  if (field.type === 'SELECT') {
    return (
      <Select value={text} onValueChange={onChange} onOpenChange={(open) => !open && onBlur()}>
        <SelectTrigger ref={ref} {...describeField(id, error)} className="w-full">
          <SelectValue placeholder="Elige una opción" />
        </SelectTrigger>
        <SelectContent position="popper">
          {field.options?.map(({ key, label }) => (
            <SelectItem key={key} value={key}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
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

function CheckboxField({
  id,
  field,
  error,
  control: { ref, value, onChange, onBlur },
}: {
  id: string;
  field: Field;
  error?: string;
  control: ControlProps;
}) {
  return (
    <div className="space-y-2">
      <label className="flex gap-2.5 text-sm font-medium">
        <input
          ref={ref}
          type="checkbox"
          checked={value === true}
          onChange={(event) => onChange(event.target.checked)}
          onBlur={onBlur}
          {...describeField(id, error)}
          className={checkboxClass}
        />
        {field.label}
      </label>
      <FieldMessage id={id} error={error} hint={field.description} />
    </div>
  );
}

function CheckboxGroup({
  id,
  field,
  label,
  error,
  control: { ref, value, onChange, onBlur },
}: {
  id: string;
  field: Field;
  label: string;
  error?: string;
  control: ControlProps;
}) {
  const chosen = Array.isArray(value) ? value : [];
  return (
    <fieldset aria-describedby={`${id}-message`} className="space-y-2">
      <legend className="text-sm leading-none font-medium">{label}</legend>
      <div className="space-y-2 pt-1">
        {field.options?.map((option, index) => (
          <label key={option.key} className="flex gap-2.5 text-sm">
            <input
              ref={index === 0 ? ref : undefined}
              type="checkbox"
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
              className={checkboxClass}
            />
            {option.label}
          </label>
        ))}
      </div>
      <FieldMessage id={id} error={error} hint={field.description} />
    </fieldset>
  );
}

const WIDE: Field['type'][] = ['TEXTAREA', 'MULTI_SELECT', 'BOOLEAN', 'FILE'];

/** Draws the fields that the server describes; it does not know any form in particular. */
export function CustomFields({
  request,
  control,
  errors,
  clearErrors,
}: {
  request: RequestDetail;
  control: Control<RequestFormValues>;
  errors: FieldErrors<RequestFormValues>;
  clearErrors: UseFormClearErrors<RequestFormValues>;
}) {
  const { fields } = request.formVersion;
  const inputs = useWatch({ control, name: 'customValues' });
  const custom = errors.customValues as
    Record<string, { message?: string } | undefined> | undefined;
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {visibleFields(fields, fromInputs(fields, inputs)).map((field) => {
        const { key, type, description, required } = field;
        const label = required ? field.label : `${field.label} (opcional)`;
        const error = custom?.[key]?.message;
        const name = `customValues.${key}` as const;
        if (type === 'FILE') {
          return (
            <FormField
              key={key}
              id={key}
              label={label}
              error={error}
              hint={description}
              className="sm:col-span-2"
            >
              <AttachmentField
                id={key}
                requestId={request.id}
                fieldKey={key}
                files={request.attachments.filter(({ fieldKey }) => fieldKey === key)}
                maxFiles={maxFilesOf(field)}
                label={field.label}
                onChange={() => clearErrors(name)}
              />
            </FormField>
          );
        }
        return (
          <Controller
            key={key}
            control={control}
            name={name}
            render={({ field: { ref, value, onChange, onBlur } }) => {
              const props = { id: key, field, error, control: { ref, value, onChange, onBlur } };
              return (
                <div className={WIDE.includes(type) ? 'sm:col-span-2' : undefined}>
                  {type === 'BOOLEAN' ? (
                    <CheckboxField {...props} />
                  ) : type === 'MULTI_SELECT' ? (
                    <CheckboxGroup {...props} label={label} />
                  ) : (
                    <FormField id={key} label={label} error={error} hint={description}>
                      <SimpleControl {...props} />
                    </FormField>
                  )}
                </div>
              );
            }}
          />
        );
      })}
    </div>
  );
}
