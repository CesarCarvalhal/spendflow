import { Navigate } from 'react-router';
import { AuthLayout } from '@/components/shared/auth-layout';
import { FormError } from '@/components/shared/form-error';
import { Button } from '@/components/ui/button';
import { useOptionalSession, useStartDemo } from '@/lib/api/hooks';

export function DemoEntryPage() {
  const session = useOptionalSession();
  const start = useStartDemo();
  if (session) return <Navigate to="/" replace />;
  return (
    <AuthLayout
      title="Prueba SpendFlow"
      description="Entra en Acme Technologies, una empresa ficticia, y sigue una compra desde que se pide hasta que se aprueba."
    >
      <ul className="list-disc space-y-1.5 pl-4 text-sm marker:text-muted-foreground">
        <li>Sin registro ni contraseña.</li>
        <li>Cambia entre empleada, responsable, finanzas y administradora.</li>
        <li>Una guía te propone tres recorridos.</li>
      </ul>
      <div className="space-y-3">
        <FormError error={start.error} />
        <Button
          size="lg"
          className="w-full"
          disabled={start.isPending}
          onClick={() => start.mutate()}
        >
          {start.isPending ? 'Preparando tu empresa…' : 'Entrar en la demo'}
        </Button>
      </div>
      <p className="text-xs text-pretty text-muted-foreground">
        Los datos son inventados y tu copia es solo tuya. Se borra a las 24 horas: no escribas
        información real.
      </p>
    </AuthLayout>
  );
}
