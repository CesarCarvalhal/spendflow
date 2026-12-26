import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../lib/api/client';

export function App() {
  const config = useQuery({
    queryKey: ['config'],
    queryFn: ({ signal }) => apiGet('/api/v1/config', signal),
  });

  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-2xl font-semibold">SpendFlow</h1>
      <p role="status" className="mt-2 text-slate-600">
        {config.isPending && 'Conectando con la API…'}
        {config.isError && 'No se puede conectar con la API.'}
        {config.isSuccess &&
          `API conectada. Modo demo ${config.data.demoMode ? 'activado' : 'desactivado'}.`}
      </p>
    </main>
  );
}
