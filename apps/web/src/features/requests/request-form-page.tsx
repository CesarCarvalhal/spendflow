import { FileSearch } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState, LoadingRows } from '@/components/shared/states';
import { Button } from '@/components/ui/button';
import { useRequest } from '@/lib/api/hooks';
import type { RequestType } from '@/lib/api/types';
import { formatRequestNumber } from '@/lib/format';
import { RequestForm } from './request-form';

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

export function NewRequestPage({ type }: { type: RequestType }) {
  return (
    <>
      <PageHeader {...COPY[type]} />
      <RequestForm key={type} type={type} request={null} />
    </>
  );
}

export function EditRequestPage() {
  const { id = '' } = useParams();
  const { data: request, isPending } = useRequest(id);
  if (isPending) return <LoadingRows rows={6} />;
  if (!request?.allowedActions.includes('edit')) {
    return (
      <EmptyState
        icon={FileSearch}
        wholePage
        title="Esta solicitud no se puede editar"
        description="Solo quien la creó puede cambiarla, mientras sea un borrador o esté devuelta."
        action={
          <Button asChild variant="outline">
            <Link to="/requests">Ver solicitudes</Link>
          </Button>
        }
      />
    );
  }
  return (
    <>
      <PageHeader title={request.title} description={formatRequestNumber(request.number)} />
      <RequestForm type={request.type} request={request} />
    </>
  );
}
