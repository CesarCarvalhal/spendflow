import { type FormField as Field, initialValues, visibleFields } from '@spendflow/shared';
import { useState } from 'react';
import { FieldControl, fieldLabel, fieldWidth } from '@/components/shared/field-control';
import { FormField } from '@/components/shared/form-field';
import { type FieldInput, fromInputs, toInputs } from '@/lib/field-values';

/** The same controls as in a request, so conditions can be tried. Nothing is saved. */
export function FormPreview({ fields }: { fields: Field[] }) {
  const [answers, setAnswers] = useState<Record<string, FieldInput>>({});
  const inputs = { ...toInputs(fields, initialValues(fields, null)), ...answers };
  if (fields.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Sin campos adicionales: solo se piden los datos principales.
      </p>
    );
  }
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {visibleFields(fields, fromInputs(fields, inputs)).map((field) => {
        const { key } = field;
        const id = `preview-${key}`;
        const shown = { ...field, label: field.label || 'Sin etiqueta' };
        if (field.type === 'FILE') {
          return (
            <FormField
              key={key}
              id={id}
              label={fieldLabel(shown)}
              hint={field.description}
              className={fieldWidth(field)}
            >
              <div
                id={id}
                className="rounded-lg border border-dashed px-4 py-5 text-center text-sm text-muted-foreground"
              >
                Aquí se adjuntan los archivos
              </div>
            </FormField>
          );
        }
        return (
          <div key={key} className={fieldWidth(field)}>
            <FieldControl
              id={id}
              field={shown}
              value={inputs[key]}
              onChange={(value) => setAnswers({ ...answers, [key]: value })}
            />
          </div>
        );
      })}
    </div>
  );
}
