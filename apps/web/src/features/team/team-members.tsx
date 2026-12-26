import { useState } from 'react';
import { FormError } from '@/components/shared/form-error';
import { MemberList } from '@/components/shared/member-list';
import { SelectInput } from '@/components/shared/select-input';
import { Button } from '@/components/ui/button';
import { useOrganizationUsers, useSetTeamMember } from '@/lib/api/hooks';
import type { Team } from '@/lib/api/types';

/** Who belongs to the team and who leads it. Each change is saved at once. */
export function TeamMembers({ team }: { team: Team }) {
  const users = useOrganizationUsers().data ?? [];
  const setMember = useSetTeamMember();
  const [userId, setUserId] = useState('');
  const change = (id: string, isManager: boolean | null) =>
    setMember.mutate(
      { teamId: team.id, userId: id, isManager },
      { onSuccess: () => setUserId('') },
    );
  const candidates = users.filter(
    ({ id, status }) => status !== 'DISABLED' && !team.members.some((member) => member.id === id),
  );
  return (
    <>
      <MemberList
        members={team.members}
        actions={({ id, name, role, isManager }) => (
          <>
            {role !== 'EMPLOYEE' && (
              <Button
                variant="ghost"
                size="sm"
                disabled={setMember.isPending}
                aria-label={
                  isManager ? `${name} deja de ser responsable` : `Hacer responsable a ${name}`
                }
                onClick={() => change(id, !isManager)}
              >
                {isManager ? 'Quitar responsable' : 'Hacer responsable'}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              disabled={setMember.isPending}
              aria-label={`Quitar a ${name} del equipo`}
              onClick={() => change(id, null)}
            >
              Quitar
            </Button>
          </>
        )}
      />
      <div className="space-y-3 border-t p-5">
        <div className="flex gap-2">
          <SelectInput
            id="new-member"
            label="Persona que quieres añadir"
            placeholder={candidates.length > 0 ? 'Añadir a una persona' : 'Ya están todos'}
            value={userId}
            options={candidates}
            onChange={setUserId}
            disabled={candidates.length === 0}
          />
          <Button
            variant="outline"
            disabled={!userId || setMember.isPending}
            onClick={() => change(userId, false)}
          >
            Añadir
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Para dirigir un equipo hace falta el rol de responsable o de administrador.
        </p>
        <FormError error={setMember.error} />
      </div>
    </>
  );
}
