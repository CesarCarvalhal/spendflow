import { type FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { AuthLayout } from '@/components/shared/auth-layout';
import { FormField } from '@/components/shared/form-field';
import { ErrorState, LoadingRows } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError, hasCode } from '@/lib/api/client';
import { errorMessage } from '@/lib/api/error-message';
import { useAcceptInvitation, useInvitation } from '@/lib/api/hooks';

const MIN_LENGTH = 12;

/** Also serves the links to choose a new password. The token never reaches the server logs. */
export function InvitePage() {
  const token = useLocation().hash.slice(1);
  const invitation = useInvitation(token);
  const accept = useAcceptInvitation();
  const navigate = useNavigate();
  const [mismatch, setMismatch] = useState(false);

  if (token && invitation.isPending) {
    return (
      <AuthLayout title="Comprobando el enlace" description="Es solo un momento.">
        <LoadingRows rows={2} />
      </AuthLayout>
    );
  }
  const isUnreachable =
    invitation.isError && !(invitation.error instanceof ApiError && invitation.error.status < 500);
  if (isUnreachable) return <ErrorState onRetry={() => void invitation.refetch()} />;
  if (!invitation.data) {
    return (
      <AuthLayout
        title="Este enlace ya no sirve"
        description={
          hasCode(invitation.error, 'NOT_IN_DEMO')
            ? errorMessage(invitation.error)
            : 'Ha caducado, ya se usó o está incompleto. Pide uno nuevo a quien administra tu empresa.'
        }
      >
        <Button asChild variant="outline" size="lg" className="w-full">
          <Link to="/login">Ir a la entrada</Link>
        </Button>
      </AuthLayout>
    );
  }

  const { purpose, email, organizationName, hasPassword } = invitation.data;
  const isExisting = purpose === 'INVITE' && hasPassword;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = data.get('password') as string;
    const isWrong = !isExisting && password !== data.get('repeated');
    setMismatch(isWrong);
    if (!isWrong) {
      accept.mutate(
        { token, password },
        { onSuccess: () => void navigate('/', { replace: true }) },
      );
    }
  };
  return (
    <AuthLayout
      title={purpose === 'RESET' ? 'Elige otra contraseña' : `Únete a ${organizationName}`}
      description={
        isExisting
          ? `Ya tienes cuenta con ${email}. Escribe tu contraseña de siempre para aceptar.`
          : `Entrarás con ${email}.`
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <input type="hidden" name="email" autoComplete="username" value={email} readOnly />
        <FormField
          id="password"
          label="Contraseña"
          hint={isExisting ? null : `Al menos ${MIN_LENGTH} caracteres.`}
        >
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={isExisting ? 'current-password' : 'new-password'}
            aria-describedby="password-message"
            required
            minLength={isExisting ? undefined : MIN_LENGTH}
            maxLength={128}
            autoFocus
          />
        </FormField>
        {!isExisting && (
          <FormField
            id="repeated"
            label="Repite la contraseña"
            error={mismatch ? 'Las contraseñas no coinciden.' : undefined}
          >
            <Input
              id="repeated"
              name="repeated"
              type="password"
              autoComplete="new-password"
              aria-invalid={mismatch}
              aria-describedby="repeated-message"
              required
              maxLength={128}
            />
          </FormField>
        )}
        {accept.isError && (
          <p role="alert" className="text-sm text-destructive">
            {hasCode(accept.error, 'INVALID_CREDENTIALS')
              ? 'La contraseña no es correcta.'
              : errorMessage(accept.error)}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={accept.isPending}>
          {accept.isPending ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
    </AuthLayout>
  );
}
