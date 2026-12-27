import { FileSearch, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { PageHeader } from '@/components/shared/page-header';
import { DetailState, EmptyState } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { useRequest, useSession } from '@/lib/api/hooks';
import type { RequestDetail, RequestType } from '@/lib/api/types';
import { formatRequestNumber } from '@/lib/format';
import { type FormLocationState, RequestForm } from './request-form';

const COPY = {
  PURCHASE: {
    title: 'Crear compra',
    description: 'Pide aprobación antes de gastar. No hace falta que hayas pagado nada.',
  },
  EXPENSE: {
    title: 'Registrar gasto',
    description: 'Justifica algo que ya has pagado y adjunta el recibo.',
  },
};

export function NewRequestPage({ type: initialType }: { type: RequestType }) {
  const [type, setType] = useState(initialType);
  const { teams } = useSession();
  if (teams.length === 0) {
    return (
      <EmptyState
        icon={Users}
        wholePage
        title="Todavía no perteneces a ningún equipo"
        description="Cada solicitud va a cargo de un equipo. Pide a quien administra tu empresa que te añada a uno."
      />
    );
  }
  return (
    <>
      <PageHeader {...COPY[type]} />
      <RequestForm type={type} onTypeChange={setType} request={null} />
    </>
  );
}

function EditRequest({ request }: { request: RequestDetail }) {
  const { state } = useLocation() as { state: FormLocationState | null };
  if (!request.allowedActions.includes('edit')) {
    return (
      <EmptyState
        icon={FileSearch}
        wholePage
        title="Esta solicitud no se puede editar"
        description="Solo quien la creó puede cambiarla, mientras sea un borrador o esté devuelta."
        action={
          <Button asChild variant="outline">
            <Link to={`/requests/${request.id}`}>Ver la solicitud</Link>
          </Button>
        }
      />
    );
  }
  return (
    <>
      <PageHeader title={request.title} description={formatRequestNumber(request.number)} />
      <RequestForm type={request.type} request={request} initialStep={state?.step ?? 1} />
    </>
  );
}

export function EditRequestPage() {
  const { id = '' } = useParams();
  return (
    <DetailState
      query={useRequest(id)}
      icon={FileSearch}
      title="No encontramos esta solicitud"
      back={{ to: '/requests', label: 'Ver solicitudes' }}
    >
      {(request) => <EditRequest key={request.id} request={request} />}
    </DetailState>
  );
}
