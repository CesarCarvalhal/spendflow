import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';
import { api, hasCode } from './client';
import { SESSION_KEY } from './query-client';
import type {
  ApprovalFilters,
  Decision,
  RequestDetail,
  RequestFilters,
  RequestInput,
  Session,
} from './types';

// The only place that asks the API for data.

/** Lists that people read whole: categories, teams, forms… Far above what a company has. */
const WHOLE_LIST = { pageSize: 100 };

// --- Session ---

const sessionQuery = queryOptions({
  queryKey: SESSION_KEY,
  queryFn: async ({ signal }): Promise<Session | null> => {
    try {
      return await api('get', '/api/v1/auth/me', {}, signal);
    } catch (error) {
      if (hasCode(error, 'UNAUTHENTICATED')) return null;
      throw error;
    }
  },
  staleTime: Infinity,
});

/** Null when nobody has signed in. */
export const useOptionalSession = () => useSuspenseQuery(sessionQuery).data;

/** Only for screens inside AppLayout, which sends everybody else to the sign-in page. */
export function useSession(): Session {
  const session = useOptionalSession();
  if (!session) throw new Error('This screen needs a session');
  return session;
}

/** Has an inbox. What they can do with each request comes in its `allowedActions`. */
export function useCanDecide(): boolean {
  const { permissions } = useSession();
  return permissions.includes('requests.decide') || permissions.includes('finance.review');
}

/** Whoever was here before, nothing of theirs stays in memory. */
function useEnter<T>(enter: (input: T) => Promise<undefined>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: enter,
    onSuccess: () => {
      client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== SESSION_KEY[0] });
      return client.resetQueries({ queryKey: SESSION_KEY });
    },
  });
}

export const useLogin = () =>
  useEnter((body: { email: string; password: string }) =>
    api('post', '/api/v1/auth/login', { body }),
  );
export const useAcceptInvitation = () =>
  useEnter((body: { token: string; password: string }) =>
    api('post', '/api/v1/auth/credential-tokens/accept', { body }),
  );

export const useInvitation = (token: string) =>
  useQuery({
    queryKey: ['invitation', token],
    queryFn: () => api('post', '/api/v1/auth/credential-tokens/verify', { body: { token } }),
    enabled: token !== '',
    staleTime: Infinity,
  });

/** Loading the page again is the simplest way to leave nothing of the previous session behind. */
export const useLogout = () =>
  useMutation({
    mutationFn: () => api('post', '/api/v1/auth/logout', {}),
    onSuccess: () => window.location.assign('/login'),
  });
export const useSwitchOrganization = () =>
  useMutation({
    mutationFn: (organizationId: string) =>
      api('post', '/api/v1/auth/switch-organization', { body: { organizationId } }),
    onSuccess: () => window.location.assign('/'),
  });

// --- Requests ---

const detailKey = (id: string) => ['requests', 'detail', id];

export const useRequests = (query: RequestFilters, enabled = true) =>
  useQuery({
    enabled,
    queryKey: ['requests', 'list', query],
    queryFn: ({ signal }) => api('get', '/api/v1/requests', { query }, signal),
  });

export const usePendingApprovals = (query: ApprovalFilters, enabled = true) =>
  useQuery({
    enabled,
    queryKey: ['requests', 'approvals', query],
    queryFn: ({ signal }) => api('get', '/api/v1/approvals', { query }, signal),
  });

export const useRequest = (id: string) =>
  useQuery({
    queryKey: detailKey(id),
    queryFn: ({ signal }) => api('get', '/api/v1/requests/{id}', { path: { id } }, signal),
  });

export const useRequestHistory = (id: string) =>
  useQuery({
    queryKey: ['requests', 'history', id],
    queryFn: ({ signal }) =>
      api('get', '/api/v1/requests/{id}/history', { path: { id }, query: WHOLE_LIST }, signal),
  });

/** A change can move lists, history, budgets, notifications and the audit log. */
function useRequestMutation<T>(
  mutate: (input: T) => Promise<RequestDetail>,
  onError?: () => Promise<void>,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: mutate,
    onError,
    onSuccess: (request) => {
      client.setQueryData(detailKey(request.id), request);
      const unaffected = [SESSION_KEY[0], 'categories', 'teams'];
      void client.invalidateQueries({
        predicate: ({ queryKey }) =>
          !unaffected.includes(queryKey[0] as string) && queryKey[2] !== request.id,
      });
      void client.invalidateQueries({ queryKey: ['requests', 'history', request.id] });
    },
  });
}

/** Creates the draft the first time; the type cannot change afterwards. */
export const useSaveRequest = () =>
  useRequestMutation(
    ({
      request,
      input: { type, ...changes },
    }: {
      request: RequestDetail | null;
      input: RequestInput;
    }) =>
      request
        ? api('patch', '/api/v1/requests/{id}', {
            path: { id: request.id },
            body: { ...changes, version: request.version },
          })
        : api('post', '/api/v1/requests', { body: { ...changes, type } }),
  );
export const useSubmitRequest = () =>
  useRequestMutation(({ id, version }: RequestDetail) =>
    api('post', '/api/v1/requests/{id}/submit', { path: { id }, body: { version } }),
  );
interface RequestChange {
  request: RequestDetail;
  comment: string | null;
}

export const useCancelRequest = () =>
  useRequestMutation(({ request: { id, version }, comment }: RequestChange) =>
    api('post', '/api/v1/requests/{id}/cancel', { path: { id }, body: { version, comment } }),
  );
export const useCloseRequest = () =>
  useRequestMutation(({ request: { id, version } }: RequestChange) =>
    api('post', '/api/v1/requests/{id}/close', { path: { id }, body: { version } }),
  );

export function useDecideRequest() {
  const client = useQueryClient();
  return useRequestMutation(
    ({
      request: { id, version, currentStep },
      decision,
      comment,
      authorizedOverrunMinor,
    }: RequestChange & {
      decision: Decision;
      /** What finance saw that was missing, and accepts. */
      authorizedOverrunMinor: number | null;
    }) =>
      api('post', '/api/v1/requests/{id}/decisions', {
        path: { id },
        body: {
          version,
          stepId: currentStep?.id ?? '',
          decision,
          comment,
          authorizedOverrunMinor,
        },
      }),
    // Most likely somebody else decided first: show it.
    () => client.invalidateQueries({ queryKey: ['requests'] }),
  );
}
export function useAddComment(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) =>
      api('post', '/api/v1/requests/{id}/comments', { path: { id }, body: { body } }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['requests', 'history', id] }),
        client.invalidateQueries({ queryKey: ['audit'] }),
      ]),
  });
}

// --- Attachments ---

export const attachmentUrl = (requestId: string, id: string) =>
  `/api/v1/requests/${requestId}/attachments/${id}`;

/** Edits the cached request: asking for it again after each file would be slower. */
function useAttachmentChange<T, R>(
  requestId: string,
  mutate: (input: T) => Promise<R>,
  apply: (files: RequestDetail['attachments'], result: R, input: T) => RequestDetail['attachments'],
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: mutate,
    onSuccess: (result, input) =>
      client.setQueryData<RequestDetail>(
        detailKey(requestId),
        (request) =>
          request && { ...request, attachments: apply(request.attachments, result, input) },
      ),
  });
}

export const useUploadAttachment = (requestId: string, fieldKey: string | null) =>
  useAttachmentChange(
    requestId,
    (file: File) => {
      const body = new FormData();
      if (fieldKey) body.set('fieldKey', fieldKey);
      body.set('file', file);
      return api('post', '/api/v1/requests/{id}/attachments', { path: { id: requestId }, body });
    },
    (files, uploaded) => [...files, uploaded],
  );
export const useRemoveAttachment = (requestId: string) =>
  useAttachmentChange(
    requestId,
    (attachmentId: string) =>
      api('delete', '/api/v1/requests/{id}/attachments/{attachmentId}', {
        path: { id: requestId, attachmentId },
      }),
    (files, _, removed) => files.filter(({ id }) => id !== removed),
  );

// --- Budgets ---

/** Of every period, or only the ones in effect on a day. */
export const useBudgets = (on?: string) =>
  useQuery({
    queryKey: ['budgets', 'list', on],
    queryFn: ({ signal }) =>
      api('get', '/api/v1/budgets', { query: { ...WHOLE_LIST, on } }, signal),
    select: ({ items }) => items,
  });

export const useBudget = (id: string) =>
  useQuery({
    queryKey: ['budgets', 'detail', id],
    queryFn: ({ signal }) => api('get', '/api/v1/budgets/{id}', { path: { id } }, signal),
  });

export const useBudgetsOverview = (on: string) =>
  useQuery({
    queryKey: ['budgets', 'overview', on],
    queryFn: ({ signal }) => api('get', '/api/v1/budgets/overview', { query: { on } }, signal),
  });

export const useBudgetBreakdown = (id: string) =>
  useQuery({
    queryKey: ['budgets', 'breakdown', id],
    queryFn: ({ signal }) => api('get', '/api/v1/budgets/{id}/breakdown', { path: { id } }, signal),
  });

export const useBudgetEntries = (id: string, page: number, pageSize: number) =>
  useQuery({
    queryKey: ['budgets', 'entries', id, page],
    queryFn: ({ signal }) =>
      api(
        'get',
        '/api/v1/budgets/{id}/entries',
        { path: { id }, query: { page, pageSize } },
        signal,
      ),
  });

export const useBudgetCommitments = (id: string, page: number, pageSize: number) =>
  useQuery({
    queryKey: ['budgets', 'commitments', id, page],
    queryFn: ({ signal }) =>
      api(
        'get',
        '/api/v1/budgets/{id}/commitments',
        { path: { id }, query: { page, pageSize } },
        signal,
      ),
  });

// --- Organization ---

export const useCategories = () =>
  useQuery({
    queryKey: ['categories'],
    queryFn: ({ signal }) => api('get', '/api/v1/categories', { query: WHOLE_LIST }, signal),
    select: ({ items }) => items,
  });

export const useTeams = () =>
  useQuery({
    queryKey: ['teams', 'list'],
    queryFn: ({ signal }) => api('get', '/api/v1/teams', { query: WHOLE_LIST }, signal),
    select: ({ items }) => items,
  });

export const useTeam = (id: string) =>
  useQuery({
    queryKey: ['teams', 'detail', id],
    queryFn: ({ signal }) => api('get', '/api/v1/teams/{id}', { path: { id } }, signal),
  });

export const useNotifications = () =>
  useQuery({
    queryKey: ['notifications', 'list'],
    queryFn: ({ signal }) =>
      api('get', '/api/v1/notifications', { query: { pageSize: 20 } }, signal),
    select: ({ items }) => items,
  });

export const useUnreadCount = () =>
  useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: ({ signal }) => api('get', '/api/v1/notifications/unread-count', {}, signal),
    select: ({ count }) => count,
  });

/** One notification, or all of them without an id. */
export function useMarkNotificationsRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string | null) =>
      id
        ? api('post', '/api/v1/notifications/{id}/read', { path: { id } })
        : api('post', '/api/v1/notifications/read-all', {}),
    onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

export const useOrganizationSettings = () =>
  useQuery({
    queryKey: ['settings'],
    queryFn: ({ signal }) => api('get', '/api/v1/organization', {}, signal),
  });

export const useOrganizationUsers = () =>
  useQuery({
    queryKey: ['users'],
    queryFn: ({ signal }) => api('get', '/api/v1/users', { query: WHOLE_LIST }, signal),
    select: ({ items }) => items,
  });

export const useForms = () =>
  useQuery({
    queryKey: ['forms'],
    queryFn: ({ signal }) => api('get', '/api/v1/forms', { query: WHOLE_LIST }, signal),
    select: ({ items }) => items,
  });

export const useApprovalRules = () =>
  useQuery({
    queryKey: ['approval-rules'],
    queryFn: ({ signal }) => api('get', '/api/v1/approval-rules', { query: WHOLE_LIST }, signal),
    select: ({ items }) => items,
  });

export const useAuditEvents = (page: number, pageSize: number) =>
  useQuery({
    queryKey: ['audit', page],
    queryFn: ({ signal }) =>
      api('get', '/api/v1/audit-events', { query: { page, pageSize } }, signal),
  });
