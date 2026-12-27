import { zodResolver } from '@hookform/resolvers/zod';
import { GRANTABLE_PERMISSIONS, type GrantablePermission, ROLES } from '@spendflow/shared';
import { UserRound } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useParams } from 'react-router';
import { z } from 'zod';
import { Checkbox } from '@/components/shared/checkbox';
import { FormDialog } from '@/components/shared/form-dialog';
import { FormError } from '@/components/shared/form-error';
import { describeField, FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { SelectInput } from '@/components/shared/select-input';
import { DetailState, QueryState } from '@/components/shared/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  useCreateCredentialLink,
  useOrganizationUser,
  useSession,
  useSetPermissions,
  useSetTeamMember,
  useSetUserEnabled,
  useTeams,
  useUpdateUser,
} from '@/lib/api/hooks';
import type { OrganizationUser } from '@/lib/api/types';
import { GRANTED_LABELS, USER_STATUS_LABELS } from '@/lib/labels';
import { nameSchema } from '@/lib/schemas';
import { AccessLink } from './access-link';
import { ROLE_OPTIONS } from './role-options';

interface Props {
  user: OrganizationUser;
  /** Nobody changes their own role or permissions. */
  isSelf: boolean;
}

const schema = z.object({ name: nameSchema, role: z.enum(ROLES) });

function DetailsPanel({ user, isSelf }: Props) {
  const save = useUpdateUser(user.id);
  const { register, control, handleSubmit, reset, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: user.name, role: user.role },
  });
  const { errors, isDirty } = formState;
  const submit = handleSubmit(({ name, role }) =>
    save.mutate(isSelf ? { name } : { name, role }, {
      onSuccess: (saved) => reset({ name: saved.name, role: saved.role }),
    }),
  );
  return (
    <Panel title="Datos">
      <form noValidate className="space-y-5" onSubmit={(event) => void submit(event)}>
        <FormField id="name" label="Nombre" error={errors.name?.message}>
          <Input {...describeField('name', errors.name?.message)} {...register('name')} />
        </FormField>
        <FormField
          id="role"
          label="Rol"
          hint={
            isSelf
              ? 'No puedes cambiar tu propio rol.'
              : 'Al cambiarlo tendrá que volver a entrar. Un empleado no puede dirigir equipos.'
          }
        >
          <Controller
            control={control}
            name="role"
            render={({ field }) => (
              <SelectInput id="role" {...field} options={ROLE_OPTIONS} disabled={isSelf} />
            )}
          />
        </FormField>
        <FormError error={save.error} />
        <Button type="submit" disabled={!isDirty || save.isPending}>
          {save.isPending ? 'Guardando…' : 'Guardar'}
        </Button>
      </form>
    </Panel>
  );
}

const PERMISSION_HELP: Record<GrantablePermission, string> = {
  'finance.review': 'Decide los pasos de finanzas y ve las solicitudes de toda la empresa.',
  'budgets.manage': 'Crea y cambia los presupuestos de cualquier equipo.',
};

/** Each change is saved at once, like the teams. */
function PermissionsPanel({ user, isSelf }: Props) {
  const save = useSetPermissions(user.id);
  const isAdmin = user.role === 'ADMIN';
  const granted = user.grantedPermissions;
  return (
    <Panel title="Permisos adicionales">
      {isAdmin && (
        <p className="mb-4 text-sm text-muted-foreground">
          Quien administra la empresa ya puede hacerlo todo.
        </p>
      )}
      <ul className="space-y-4">
        {GRANTABLE_PERMISSIONS.map((permission) => (
          <li key={permission}>
            <label className="flex gap-2.5 text-sm">
              <Checkbox
                checked={isAdmin || granted.includes(permission)}
                disabled={isAdmin || isSelf || save.isPending}
                onChange={(event) =>
                  save.mutate(
                    event.target.checked
                      ? [...granted, permission]
                      : granted.filter((item) => item !== permission),
                  )
                }
              />
              <span>
                <span className="block font-medium">{GRANTED_LABELS[permission]}</span>
                <span className="text-muted-foreground">{PERMISSION_HELP[permission]}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {!isAdmin && (
        <p className="mt-4 text-xs text-muted-foreground">
          Se guardan al marcarlos, y la persona tendrá que volver a entrar.
        </p>
      )}
      <FormError error={save.error} />
    </Panel>
  );
}

function TeamsPanel({ user }: { user: OrganizationUser }) {
  const setMember = useSetTeamMember();
  return (
    <Panel title="Equipos">
      <QueryState query={useTeams()}>
        {(teams) => (
          <ul className="space-y-3">
            {teams.map(({ id, name, members }) => (
              <li key={id}>
                <label className="flex items-start gap-2.5 text-sm">
                  <Checkbox
                    checked={user.teams.some((team) => team.id === id)}
                    disabled={setMember.isPending || user.status === 'DISABLED'}
                    onChange={(event) =>
                      setMember.mutate({
                        teamId: id,
                        userId: user.id,
                        isManager: event.target.checked ? false : null,
                      })
                    }
                  />
                  <span className="min-w-0 flex-1">{name}</span>
                  {members.some((member) => member.id === user.id && member.isManager) && (
                    <Badge variant="secondary">Responsable</Badge>
                  )}
                </label>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      <p className="mt-4 text-xs text-muted-foreground">
        Se guardan al marcarlos. Quién dirige cada equipo se elige en la página del equipo.
      </p>
      <FormError error={setMember.error} />
    </Panel>
  );
}

function AccessPanel({ user, isSelf }: Props) {
  const [isDisabling, setDisabling] = useState(false);
  const setEnabled = useSetUserEnabled(user.id);
  const createLink = useCreateCredentialLink(user.id);
  const isDisabled = user.status === 'DISABLED';
  return (
    <Panel title="Acceso">
      <div className="space-y-4 text-sm">
        <p className="text-muted-foreground">
          {isDisabled
            ? 'No puede entrar. Sus solicitudes y decisiones se conservan.'
            : user.status === 'INVITED'
              ? 'Todavía no ha aceptado la invitación.'
              : 'Si ha olvidado su contraseña, genera un enlace para que elija otra.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {isDisabled ? (
            <Button disabled={setEnabled.isPending} onClick={() => setEnabled.mutate(true)}>
              Reactivar
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                disabled={createLink.isPending}
                onClick={() => createLink.mutate(undefined)}
              >
                {user.status === 'INVITED' ? 'Generar otra invitación' : 'Cambiar contraseña'}
              </Button>
              {!isSelf && (
                <Button variant="destructive" onClick={() => setDisabling(true)}>
                  Desactivar
                </Button>
              )}
            </>
          )}
        </div>
        {createLink.data && !isDisabled && (
          <AccessLink key={createLink.data.link} link={createLink.data.link} name={user.name} />
        )}
        <FormError error={createLink.error ?? (isDisabling ? null : setEnabled.error)} />
      </div>
      {isDisabling && (
        <FormDialog
          title={`Desactivar a ${user.name}`}
          description="Se cerrará su sesión y no podrá volver a entrar hasta que la reactives. Lo que ha hecho se conserva."
          confirm="Desactivar"
          isDestructive
          mutation={setEnabled}
          onSubmit={() => setEnabled.mutate(false, { onSuccess: () => setDisabling(false) })}
          onClose={() => setDisabling(false)}
        />
      )}
    </Panel>
  );
}

export function UserPage() {
  const { id = '' } = useParams();
  const session = useSession();
  return (
    <DetailState
      query={useOrganizationUser(id)}
      icon={UserRound}
      title="No encontramos a esta persona"
      back={{ to: '/settings/users', label: 'Ver usuarios' }}
    >
      {(user) => {
        const isSelf = user.id === session.user.id;
        return (
          <>
            <PageHeader
              title={user.name}
              description={user.email}
              actions={
                user.status !== 'ACTIVE' && (
                  <Badge variant="outline">{USER_STATUS_LABELS[user.status]}</Badge>
                )
              }
            />
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <div className="min-w-0 space-y-4">
                <DetailsPanel key={user.id} user={user} isSelf={isSelf} />
                <AccessPanel user={user} isSelf={isSelf} />
              </div>
              <div className="min-w-0 space-y-4">
                <TeamsPanel user={user} />
                <PermissionsPanel user={user} isSelf={isSelf} />
              </div>
            </div>
          </>
        );
      }}
    </DetailState>
  );
}
