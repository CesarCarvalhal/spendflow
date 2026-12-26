import { Link } from 'react-router';
import { Notice } from '@/components/shared/notice';
import { useOrganizationUsers } from '@/lib/api/hooks';
import { canDecide } from './approval-rule-schema';

/** Nobody approves their own request, so with one person theirs would never move on. */
export function DecidersNotice() {
  const users = useOrganizationUsers().data;
  if (!users || users.filter(canDecide).length >= 2) return null;
  return (
    <Notice>
      Hacen falta al menos dos personas que puedan aprobar: nadie decide sobre sus propias
      solicitudes. Invita a alguien más o cambia su rol en{' '}
      <Link to="/settings/users" className="underline underline-offset-4">
        Usuarios
      </Link>
      .
    </Notice>
  );
}
