import { zodResolver } from '@hookform/resolvers/zod';
import { ROLES } from '@spendflow/shared';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormDialog } from '@/components/shared/form-dialog';
import { describeField, FormField } from '@/components/shared/form-field';
import { SelectInput } from '@/components/shared/select-input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { hasCode } from '@/lib/api/client';
import { useInviteUser } from '@/lib/api/hooks';
import { nameSchema } from '@/lib/schemas';
import { AccessLink } from './access-link';
import { ROLE_OPTIONS } from './role-options';

const schema = z.object({
  name: nameSchema,
  email: z.email('Escribe un correo válido.').max(254, 'Es demasiado largo.'),
  role: z.enum(ROLES),
});

export function InviteDialog({ onClose }: { onClose: () => void }) {
  const invite = useInviteUser();
  const { register, control, handleSubmit, setError, formState } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', role: 'EMPLOYEE' },
  });
  const { errors } = formState;

  if (invite.data) {
    const { user, link } = invite.data;
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-md" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>Invitación creada</DialogTitle>
          </DialogHeader>
          <AccessLink link={link} name={user.name} />
          <Button className="justify-self-end" onClick={onClose}>
            Listo
          </Button>
        </DialogContent>
      </Dialog>
    );
  }
  const isRepeated = hasCode(invite.error, 'DUPLICATE_VALUE');
  return (
    <FormDialog
      title="Invitar a una persona"
      description="Recibirás un enlace para que elija su contraseña."
      confirm="Crear invitación"
      mutation={{ isPending: invite.isPending, error: isRepeated ? null : invite.error }}
      onSubmit={handleSubmit((values) =>
        invite.mutate(values, {
          onError: (error) => {
            if (hasCode(error, 'DUPLICATE_VALUE')) {
              setError('email', { message: 'Ya hay alguien en la empresa con este correo.' });
            }
          },
        }),
      )}
      onClose={onClose}
    >
      <FormField id="name" label="Nombre" error={errors.name?.message}>
        <Input
          {...describeField('name', errors.name?.message)}
          {...register('name')}
          autoComplete="off"
        />
      </FormField>
      <FormField id="email" label="Correo" error={errors.email?.message}>
        <Input
          {...describeField('email', errors.email?.message)}
          {...register('email')}
          type="email"
          autoComplete="off"
        />
      </FormField>
      <FormField id="role" label="Rol" error={errors.role?.message}>
        <Controller
          control={control}
          name="role"
          render={({ field }) => <SelectInput id="role" {...field} options={ROLE_OPTIONS} />}
        />
      </FormField>
    </FormDialog>
  );
}
