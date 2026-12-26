import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Input } from '@/components/ui/input';
import { nameSchema } from '@/lib/schemas';
import { FormDialog } from './form-dialog';
import { describeField, FormField } from './form-field';

const schema = z.object({ name: nameSchema });

/** Creates or renames something that only has a name. */
export function NameDialog({
  title,
  confirm,
  name = '',
  mutation,
  onSave,
  onClose,
}: {
  title: string;
  confirm?: string;
  name?: string;
  mutation: { isPending: boolean; error: unknown };
  onSave: (name: string) => void;
  onClose: () => void;
}) {
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name },
  });
  const error = formState.errors.name?.message;
  return (
    <FormDialog
      title={title}
      confirm={confirm}
      mutation={mutation}
      onSubmit={handleSubmit((values) => onSave(values.name))}
      onClose={onClose}
    >
      <FormField id="name" label="Nombre" error={error}>
        <Input {...describeField('name', error)} {...register('name')} autoComplete="off" />
      </FormField>
    </FormDialog>
  );
}
