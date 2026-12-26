import { maxFilesOf, visibleFields } from '@spendflow/shared';
import {
  type Control,
  Controller,
  type FieldErrors,
  type UseFormClearErrors,
  useWatch,
} from 'react-hook-form';
import { FieldControl, fieldLabel, fieldWidth } from '@/components/shared/field-control';
import { FormField } from '@/components/shared/form-field';
import type { RequestDetail } from '@/lib/api/types';
import { fromInputs } from '@/lib/field-values';
import { AttachmentField } from './attachments';
import type { RequestFormValues } from './request-schema';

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
        const { key } = field;
        const error = custom?.[key]?.message;
        const name = `customValues.${key}` as const;
        if (field.type === 'FILE') {
          return (
            <FormField
              key={key}
              id={key}
              label={fieldLabel(field)}
              error={error}
              hint={field.description}
              className={fieldWidth(field)}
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
            render={({ field: { ref, value, onChange, onBlur } }) => (
              <div className={fieldWidth(field)}>
                <FieldControl
                  id={key}
                  field={field}
                  error={error}
                  ref={ref}
                  value={value}
                  onChange={onChange}
                  onBlur={onBlur}
                />
              </div>
            )}
          />
        );
      })}
    </div>
  );
}
