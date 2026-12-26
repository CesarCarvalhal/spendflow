import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { mockServer } from '@/mocks/server';
import type { Decision, RequestFilters, RequestInput } from './types';

// The only place that knows where the data comes from. Phase 2 swaps the mock for the API.
const LATENCY_MS = 250;

async function call<T>(work: () => T): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
  return structuredClone(work());
}

const sessionQuery = queryOptions({
  queryKey: ['session'],
  queryFn: () => call(() => mockServer.getSession()),
  staleTime: Infinity,
});

/** Only for components inside AppLayout, which waits for the session. */
export const useSession = () => useSuspenseQuery(sessionQuery).data;

/** Role, permissions and data all change with the session, so nothing cached survives. */
function useSessionChange<T>(change: (input: T) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: T) => call(() => change(input)),
    onSuccess: () => client.resetQueries(),
  });
}

export const useSwitchDemoUser = () =>
  useSessionChange((userId: string) => mockServer.switchDemoUser(userId));
export const useSwitchOrganization = () =>
  useSessionChange((id: string) => mockServer.switchOrganization(id));
export const useResetDemo = () => useSessionChange<void>(() => mockServer.reset());

export const useDemoUsers = () =>
  useQuery({ queryKey: ['demo-users'], queryFn: () => call(() => mockServer.getDemoUsers()) });

export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: () => call(() => mockServer.getCategories()) });

export const useRequests = (filters: RequestFilters) =>
  useQuery({
    queryKey: ['requests', 'list', filters],
    queryFn: () => call(() => mockServer.listRequests(filters)),
  });

export const usePendingApprovals = (enabled = true) =>
  useQuery({
    queryKey: ['requests', 'pending-approvals'],
    queryFn: () => call(() => mockServer.listPendingApprovals()),
    enabled,
  });

export const useRequest = (id: string) =>
  useQuery({
    queryKey: ['requests', 'detail', id],
    queryFn: () => call(() => mockServer.getRequest(id)),
    retry: false,
  });

/** A request change can move budgets, approvals, notifications and the audit log. */
function useRequestMutation<T, R>(mutate: (input: T) => R) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: T) => call(() => mutate(input)),
    onSuccess: () =>
      client.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] !== 'session' }),
  });
}

export const useSaveRequest = () =>
  useRequestMutation(
    ({ id, input, submit }: { id: string | null; input: RequestInput; submit: boolean }) =>
      mockServer.saveRequest(id, input, submit),
  );
export const useDecideRequest = (id: string) =>
  useRequestMutation(({ decision, comment }: { decision: Decision; comment: string | null }) =>
    mockServer.decideRequest(id, decision, comment),
  );
export const useCancelRequest = (id: string) =>
  useRequestMutation<void, unknown>(() => mockServer.cancelRequest(id));
export const useCommentRequest = (id: string) =>
  useRequestMutation((comment: string) => mockServer.commentRequest(id, comment));

export const useBudgets = () =>
  useQuery({ queryKey: ['budgets', 'list'], queryFn: () => call(() => mockServer.listBudgets()) });

export const useBudget = (id: string) =>
  useQuery({
    queryKey: ['budgets', 'detail', id],
    queryFn: () => call(() => mockServer.getBudget(id)),
    retry: false,
  });

export const useTeams = () =>
  useQuery({ queryKey: ['teams'], queryFn: () => call(() => mockServer.listTeams()) });

export const useNotifications = () =>
  useQuery({
    queryKey: ['notifications'],
    queryFn: () => call(() => mockServer.listNotifications()),
  });

export function useMarkNotificationsRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => call(() => mockServer.markNotificationsRead(ids)),
    onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

export const useOrganizationSettings = () =>
  useQuery({ queryKey: ['settings'], queryFn: () => call(() => mockServer.getSettings()) });
export const useOrganizationUsers = () =>
  useQuery({ queryKey: ['users'], queryFn: () => call(() => mockServer.listUsers()) });
export const useForms = () =>
  useQuery({ queryKey: ['forms'], queryFn: () => call(() => mockServer.listForms()) });
export const useApprovalRules = () =>
  useQuery({
    queryKey: ['approval-rules'],
    queryFn: () => call(() => mockServer.listApprovalRules()),
  });
export const useAuditEvents = () =>
  useQuery({ queryKey: ['audit'], queryFn: () => call(() => mockServer.listAuditEvents()) });
