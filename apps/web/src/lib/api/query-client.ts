import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError, hasCode } from './client';

export const SESSION_KEY = ['session'];

/** The session ended on the server: AppLayout sees it and shows the sign-in page. */
const onError = (error: unknown) => {
  if (hasCode(error, 'UNAUTHENTICATED')) queryClient.setQueryData(SESSION_KEY, null);
};

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // An answer such as "not found" will not change by asking again.
      retry: (failures, error) =>
        failures < 2 && !(error instanceof ApiError && error.status < 500),
    },
  },
});
