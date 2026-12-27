import type { Permission } from '@spendflow/shared';
import { Compass, Lock } from 'lucide-react';
import { Link, Outlet } from 'react-router';
import { EmptyState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { useSession } from '@/lib/api/hooks';

const backHome = (
  <Button asChild variant="outline">
    <Link to="/">Volver al inicio</Link>
  </Button>
);

/** Hides screens nobody could use. The API is what actually protects the data. */
export function RequireAnyPermission({ anyOf }: { anyOf: Permission[] }) {
  const { permissions } = useSession();
  if (anyOf.some((permission) => permissions.includes(permission))) return <Outlet />;
  return (
    <EmptyState
      icon={Lock}
      wholePage
      title="No tienes acceso a esta sección"
      description="Si crees que deberías tenerlo, habla con quien administra tu empresa."
      action={backHome}
    />
  );
}

export function NotFoundPage() {
  return (
    <EmptyState
      icon={Compass}
      wholePage
      title="Esta página no existe"
      description="Puede que el enlace esté incompleto o haya cambiado."
      action={backHome}
    />
  );
}
