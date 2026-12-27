import type { FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router';
import { AuthLayout } from '@/components/shared/auth-layout';
import { FormField } from '@/components/shared/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { hasCode } from '@/lib/api/client';
import { errorMessage } from '@/lib/api/error-message';
import { useLogin, useOptionalSession } from '@/lib/api/hooks';

export function LoginPage() {
  const session = useOptionalSession();
  const login = useLogin();
  const { state } = useLocation() as { state: { from?: string } | null };
  if (session) return <Navigate to={state?.from ?? '/'} replace />;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    login.mutate({ email: data.get('email') as string, password: data.get('password') as string });
  };
  return (
    <AuthLayout title="Entra en SpendFlow" description="Usa el correo con el que te invitaron.">
      <form onSubmit={submit} className="space-y-4">
        <FormField id="email" label="Correo">
          <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
        </FormField>
        <FormField id="password" label="Contraseña">
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
          />
        </FormField>
        {login.isError && (
          <p role="alert" className="text-sm text-destructive">
            {hasCode(login.error, 'INVALID_CREDENTIALS')
              ? 'El correo o la contraseña no son correctos.'
              : errorMessage(login.error)}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={login.isPending}>
          {login.isPending ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
      <p className="text-xs text-pretty text-muted-foreground">
        ¿No recuerdas la contraseña? Pide un enlace nuevo a quien administra tu empresa.
      </p>
    </AuthLayout>
  );
}
