import { effectivePermissions, type Permission } from '@spendflow/shared';
import type {
  AppNotification,
  ApprovalRule,
  ApprovalStep,
  AuditEvent,
  Budget,
  BudgetBreakdown,
  Decision,
  DemoUser,
  FormSummary,
  HistoryAction,
  HistoryEvent,
  OrganizationSettings,
  OrganizationUser,
  Page,
  Ref,
  RequestAction,
  RequestDetail,
  RequestFilters,
  RequestInput,
  RequestStatus,
  RequestSummary,
  Session,
  StepType,
  Team,
} from '@/lib/api/types';
import {
  APPROVAL_RULES,
  DEMO_USERS,
  daysFromToday,
  type Member,
  ORGANIZATIONS,
  type OrganizationFixture,
} from './fixtures';

// Stands in for the API until phase 2: just enough behaviour to navigate the interface.
// The real rules live in the API and are described in docs/WORKFLOWS.md.

interface StoredRequest extends Omit<
  RequestDetail,
  'budget' | 'allowedActions' | 'currentStep' | 'purchase'
> {
  purchaseNumber: number | null;
}

interface Organization extends OrganizationFixture {
  stored: StoredRequest[];
}

class MockApiError extends Error {
  constructor(readonly status: 403 | 404) {
    super(`Mock API error ${status}`);
  }
}

const cents = (euros: number) => Math.round(euros * 100);
const isoDate = (date: Date) => date.toLocaleDateString('sv-SE');
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

let nextId = 0;
const newId = (prefix: string) => `${prefix}-${++nextId}`;

let organizations: Organization[] = ORGANIZATIONS.map(createOrganization);
let current = { userId: 'ana', organizationId: 'acme' };
const readNotifications = new Set<string>();

function createOrganization(fixture: OrganizationFixture): Organization {
  const organization: Organization = { ...fixture, stored: [] };
  organization.stored = fixture.requests.map((seed): StoredRequest => {
    const createdAt = daysFromToday(-seed.daysAgo);
    const requester = person(organization, seed.requesterId);
    const steps = buildSteps(organization, cents(seed.euros));
    const history: HistoryEvent[] = [];
    const record = (action: HistoryAction, actor: Ref, hour: number, comment?: string) =>
      history.push({
        id: newId('event'),
        action,
        actor,
        at: daysFromToday(-seed.daysAgo, hour).toISOString(),
        comment: comment ?? null,
      });

    record('CREATED', requester, 9);
    if (seed.status !== 'DRAFT') record('SUBMITTED', requester, 10);
    steps.slice(0, seed.approvedSteps).forEach((step, index) => {
      const actor = approverFor(organization, step.type, seed.teamId);
      decide(step, 'APPROVED', actor, daysFromToday(-seed.daysAgo, 11 + index));
      record('APPROVED', actor, 11 + index);
    });

    const pending = steps[seed.approvedSteps];
    if (seed.status === 'PENDING_APPROVAL' && pending) pending.status = 'ACTIVE';
    if ((seed.status === 'RETURNED' || seed.status === 'REJECTED') && pending) {
      const actor = approverFor(organization, pending.type, seed.teamId);
      decide(pending, seed.status, actor, daysFromToday(-seed.daysAgo, 16));
      record(seed.status, actor, 16, seed.comment);
    }
    if (seed.status === 'CANCELLED') record('CANCELLED', requester, 12);
    if (['RETURNED', 'REJECTED', 'CANCELLED'].includes(seed.status)) skipWaiting(steps);

    return {
      id: `request-${seed.number}`,
      number: seed.number,
      type: seed.type,
      status: seed.status,
      title: seed.title,
      description: seed.description,
      amountMinor: cents(seed.euros),
      requester,
      team: find(fixture.teams, seed.teamId),
      category: find(fixture.categories, seed.categoryId),
      supplier: seed.supplier || null,
      spendDate: isoDate(daysFromToday(seed.type === 'PURCHASE' ? 10 : -seed.daysAgo - 1)),
      createdAt: createdAt.toISOString(),
      purchaseNumber: seed.purchaseNumber ?? null,
      steps: seed.status === 'DRAFT' ? [] : steps,
      attachments: seed.file
        ? [{ id: newId('file'), fileName: seed.file, sizeBytes: 184_320 }]
        : [],
      history,
    };
  });
  return organization;
}

function find<T extends { id: string }>(items: T[], id: string): T {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) throw new MockApiError(404);
  return item;
}

function toRef({ id, name }: Ref): Ref {
  return { id, name };
}

function person(organization: OrganizationFixture, id: string): Ref {
  return toRef(find(organization.members, id));
}

function buildSteps(organization: OrganizationFixture, amountMinor: number): ApprovalStep[] {
  const rule = APPROVAL_RULES.find(
    ({ aboveEuros }) => aboveEuros === null || amountMinor > cents(aboveEuros),
  );
  return (rule?.steps ?? []).map((type) => ({
    id: newId('step'),
    type,
    status: 'WAITING',
    assignee:
      type === 'SPECIFIC_USER' && organization.directorId
        ? person(organization, organization.directorId)
        : null,
    decidedBy: null,
    decidedAt: null,
  }));
}

function approverFor(organization: OrganizationFixture, type: StepType, teamId: string): Ref {
  const approver = organization.members.find((member) =>
    type === 'TEAM_MANAGER'
      ? member.managesTeamIds.includes(teamId)
      : type === 'FINANCE'
        ? member.granted.includes('finance.review')
        : member.id === organization.directorId,
  );
  if (!approver) throw new MockApiError(404);
  return toRef(approver);
}

function decide(step: ApprovalStep, status: ApprovalStep['status'], by: Ref, at: Date): void {
  Object.assign(step, { status, decidedBy: by, decidedAt: at.toISOString() });
}

function skipWaiting(steps: ApprovalStep[]): void {
  for (const step of steps) {
    if (step.status === 'WAITING' || step.status === 'ACTIVE') step.status = 'SKIPPED';
  }
}

interface Viewer {
  organization: Organization;
  member: Member;
  permissions: ReadonlySet<Permission>;
}

function viewer(): Viewer {
  const organization = find(organizations, current.organizationId);
  const member = find(organization.members, current.userId);
  return { organization, member, permissions: effectivePermissions(member.role, member.granted) };
}

function requirePermission(permission: Permission): Viewer {
  const context = viewer();
  if (!context.permissions.has(permission)) throw new MockApiError(403);
  return context;
}

const activeStep = (request: StoredRequest) =>
  request.steps.find((step) => step.status === 'ACTIVE') ?? null;

function canView({ member, permissions }: Viewer, request: StoredRequest): boolean {
  if (request.requester.id === member.id || member.role === 'ADMIN') return true;
  if (request.status === 'DRAFT') return false;
  return (
    member.managesTeamIds.includes(request.team.id) ||
    permissions.has('finance.review') ||
    request.steps.some((step) => step.assignee?.id === member.id)
  );
}

/** With `asSubstitute`, admins also count for steps that belong to somebody else. */
function canDecide(
  { member, permissions }: Viewer,
  request: StoredRequest,
  asSubstitute: boolean,
): boolean {
  const step = activeStep(request);
  if (!step || request.requester.id === member.id) return false;
  if (request.steps.some((other) => other.decidedBy?.id === member.id)) return false;
  if (asSubstitute && member.role === 'ADMIN') return true;
  if (step.type === 'TEAM_MANAGER') return member.managesTeamIds.includes(request.team.id);
  if (step.type === 'FINANCE') return member.role !== 'ADMIN' && permissions.has('finance.review');
  return step.assignee?.id === member.id;
}

function allowedActions(context: Viewer, request: StoredRequest): RequestAction[] {
  const actions: RequestAction[] = [];
  if (canDecide(context, request, true)) actions.push('approve', 'return', 'reject');
  if (request.requester.id === context.member.id) {
    const editable = request.status === 'DRAFT' || request.status === 'RETURNED';
    if (editable) actions.push('edit', 'submit');
    if (editable || request.status === 'PENDING_APPROVAL') actions.push('cancel');
  }
  if (request.status !== 'DRAFT') actions.push('comment');
  return actions;
}

function toSummary(request: StoredRequest): RequestSummary {
  const step = activeStep(request);
  return {
    id: request.id,
    number: request.number,
    type: request.type,
    status: request.status,
    title: request.title,
    amountMinor: request.amountMinor,
    requester: request.requester,
    team: request.team,
    category: request.category,
    supplier: request.supplier,
    spendDate: request.spendDate,
    createdAt: request.createdAt,
    currentStep: step && { type: step.type, assignee: step.assignee },
  };
}

function toDetail(context: Viewer, request: StoredRequest): RequestDetail {
  const purchase = context.organization.stored.find(
    (candidate) => candidate.number === request.purchaseNumber,
  );
  const budget = visibleBudgets(context).find((candidate) => candidate.team.id === request.team.id);
  return {
    ...toSummary(request),
    description: request.description,
    steps: request.steps.map((step) => ({ ...step })),
    attachments: [...request.attachments],
    history: [...request.history].reverse(),
    purchase: purchase ? { id: purchase.id, number: purchase.number, title: purchase.title } : null,
    budget: budget
      ? {
          id: budget.id,
          availableMinor: budget.availableMinor,
          status:
            budget.availableMinor >= (request.amountMinor ?? 0) ? 'SUFFICIENT' : 'INSUFFICIENT',
        }
      : null,
    allowedActions: allowedActions(context, request),
  };
}

function getStored(context: Viewer, id: string): StoredRequest {
  const request = find(context.organization.stored, id);
  if (!canView(context, request)) throw new MockApiError(404);
  return request;
}

const newestFirst = (a: StoredRequest, b: StoredRequest) => b.number - a.number;

function monthLabel(monthsAgo: number): string {
  const now = new Date();
  return isoDate(new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1));
}

function teamRequests(organization: Organization, teamId: string, type: StoredRequest['type']) {
  return organization.stored.filter(
    (request) => request.team.id === teamId && request.type === type,
  );
}

const amounts = (requests: StoredRequest[]) =>
  sum(requests.map((request) => request.amountMinor ?? 0));

function buildBudget(
  organization: Organization,
  { teamId, euros, monthlyEuros }: OrganizationFixture['budgets'][number],
): Budget {
  const year = new Date().getFullYear();
  const amountMinor = cents(euros);
  const committedMinor = amounts(
    teamRequests(organization, teamId, 'PURCHASE').filter(({ status }) => status === 'APPROVED'),
  );
  const consumedMinor =
    cents(sum(Object.values(monthlyEuros).flat())) +
    amounts(
      teamRequests(organization, teamId, 'EXPENSE').filter(({ status }) => status === 'APPROVED'),
    );
  return {
    id: `budget-${teamId}`,
    name: `Presupuesto ${year}`,
    team: find(organization.teams, teamId),
    startsOn: `${year}-01-01`,
    endsOn: `${year}-12-31`,
    amountMinor,
    committedMinor,
    consumedMinor,
    availableMinor: amountMinor - committedMinor - consumedMinor,
    pendingMinor: amounts(
      organization.stored.filter(
        (request) => request.team.id === teamId && request.status === 'PENDING_APPROVAL',
      ),
    ),
    consumedPercent: Math.round((consumedMinor / amountMinor) * 100),
  };
}

const seesAllBudgets = ({ member, permissions }: Viewer) =>
  member.role === 'ADMIN' || permissions.has('finance.review') || permissions.has('budgets.manage');

function visibleBudgets(context: Viewer): Budget[] {
  const { organization, member } = context;
  return organization.budgets
    .filter(({ teamId }) => seesAllBudgets(context) || member.teamIds.includes(teamId))
    .map((budget) => buildBudget(organization, budget));
}

export const mockServer = {
  getSession(): Session {
    const { organization, member, permissions } = viewer();
    return {
      user: { ...toRef(member), email: member.email },
      role: member.role,
      permissions: [...permissions],
      organization: { ...toRef(organization), currency: 'EUR' },
      organizations: organizations
        .filter(({ members }) => members.some(({ id }) => id === member.id))
        .map(toRef),
      teams: organization.teams.filter(({ id }) => member.teamIds.includes(id)),
      demoMode: true,
    };
  },

  getDemoUsers(): DemoUser[] {
    return DEMO_USERS.map(({ id, description }) => ({
      ...person(find(organizations, 'acme'), id),
      description,
    }));
  },

  switchDemoUser(userId: string): void {
    current = { userId, organizationId: 'acme' };
  },

  switchOrganization(organizationId: string): void {
    find(find(organizations, organizationId).members, current.userId);
    current = { ...current, organizationId };
  },

  reset(): void {
    organizations = ORGANIZATIONS.map(createOrganization);
    current = { userId: 'ana', organizationId: 'acme' };
    readNotifications.clear();
  },

  getCategories(): Ref[] {
    return viewer().organization.categories;
  },

  listRequests({ page = 1, pageSize = 10, ...filters }: RequestFilters): Page<RequestSummary> {
    const context = viewer();
    const search = filters.search?.trim().toLocaleLowerCase('es');
    const matches = context.organization.stored
      .filter((request) => canView(context, request))
      .filter((request) => !filters.type || request.type === filters.type)
      .filter((request) => !filters.status || request.status === filters.status)
      .filter((request) => !filters.teamId || request.team.id === filters.teamId)
      .filter((request) => !filters.mine || request.requester.id === context.member.id)
      .filter(
        (request) =>
          !search ||
          [`SF-${request.number}`, request.title, request.supplier, request.requester.name].some(
            (text) => text?.toLocaleLowerCase('es').includes(search),
          ),
      )
      .sort(newestFirst);
    return {
      items: matches.slice((page - 1) * pageSize, page * pageSize).map(toSummary),
      page,
      pageSize,
      total: matches.length,
    };
  },

  listPendingApprovals(): RequestSummary[] {
    const context = viewer();
    return context.organization.stored
      .filter((request) => canDecide(context, request, false))
      .sort((a, b) => a.number - b.number)
      .map(toSummary);
  },

  getRequest(id: string): RequestDetail {
    const context = viewer();
    return toDetail(context, getStored(context, id));
  },

  saveRequest(id: string | null, input: RequestInput, submit: boolean): RequestDetail {
    const context = viewer();
    const { organization, member } = context;
    const now = new Date();
    let request: StoredRequest;
    if (id) {
      request = getStored(context, id);
      if (!allowedActions(context, request).includes('edit')) throw new MockApiError(403);
    } else {
      const number = Math.max(100, ...organization.stored.map((stored) => stored.number)) + 1;
      request = {
        id: `request-${number}`,
        number,
        type: input.type,
        status: 'DRAFT',
        title: input.title,
        description: null,
        amountMinor: null,
        requester: toRef(member),
        team: find(organization.teams, input.teamId),
        category: find(organization.categories, input.categoryId),
        supplier: null,
        spendDate: null,
        createdAt: now.toISOString(),
        purchaseNumber: null,
        steps: [],
        attachments: [],
        history: [],
      };
      addHistory(request, 'CREATED', member);
      organization.stored.push(request);
    }
    Object.assign(request, {
      title: input.title,
      description: input.description,
      supplier: input.supplier,
      amountMinor: input.amountMinor,
      spendDate: input.spendDate,
      team: find(organization.teams, input.teamId),
      category: find(organization.categories, input.categoryId),
      purchaseNumber: input.purchaseId ? find(organization.stored, input.purchaseId).number : null,
      attachments: input.attachments.map((file) => ({ id: newId('file'), ...file })),
    });
    if (submit) {
      request.status = 'PENDING_APPROVAL';
      request.steps = buildSteps(organization, request.amountMinor ?? 0);
      const [first] = request.steps;
      if (first) first.status = 'ACTIVE';
      addHistory(request, 'SUBMITTED', member);
    }
    return toDetail(context, request);
  },

  decideRequest(id: string, decision: Decision, comment: string | null): RequestDetail {
    const context = viewer();
    const request = getStored(context, id);
    const step = activeStep(request);
    if (!step || !canDecide(context, request, true)) throw new MockApiError(403);

    const outcome = { APPROVE: 'APPROVED', REJECT: 'REJECTED', RETURN: 'RETURNED' } as const;
    decide(step, outcome[decision], toRef(context.member), new Date());
    addHistory(request, outcome[decision], context.member, comment);

    const next = request.steps.find(({ status }) => status === 'WAITING');
    if (decision !== 'APPROVE') {
      skipWaiting(request.steps);
      request.status = outcome[decision];
    } else if (next) {
      next.status = 'ACTIVE';
    } else {
      request.status = 'APPROVED';
    }
    return toDetail(context, request);
  },

  cancelRequest(id: string): RequestDetail {
    const context = viewer();
    const request = getStored(context, id);
    if (!allowedActions(context, request).includes('cancel')) throw new MockApiError(403);
    skipWaiting(request.steps);
    request.status = 'CANCELLED';
    addHistory(request, 'CANCELLED', context.member);
    return toDetail(context, request);
  },

  commentRequest(id: string, comment: string): RequestDetail {
    const context = viewer();
    const request = getStored(context, id);
    addHistory(request, 'COMMENTED', context.member, comment);
    return toDetail(context, request);
  },

  listBudgets(): Budget[] {
    return visibleBudgets(viewer());
  },

  getBudget(id: string): Budget & { breakdown: BudgetBreakdown | null } {
    const context = viewer();
    const { organization, member } = context;
    const budget = find(visibleBudgets(context), id);
    const teamId = budget.team.id;
    if (!seesAllBudgets(context) && !member.managesTeamIds.includes(teamId)) {
      return { ...budget, breakdown: null };
    }
    const monthly = Object.entries(
      organization.budgets.find((candidate) => candidate.teamId === teamId)?.monthlyEuros ?? {},
    );
    const expenses = teamRequests(organization, teamId, 'EXPENSE').filter(
      ({ status }) => status === 'APPROVED',
    );
    return {
      ...budget,
      breakdown: {
        byMonth: [5, 4, 3, 2, 1, 0].map((monthsAgo) => ({
          month: monthLabel(monthsAgo),
          amountMinor:
            monthsAgo === 0
              ? amounts(expenses)
              : cents(sum(monthly.map(([, values]) => values[5 - monthsAgo] ?? 0))),
        })),
        byCategory: organization.categories
          .map((category) => ({
            category,
            amountMinor:
              cents(sum(monthly.find(([id]) => id === category.id)?.[1] ?? [])) +
              amounts(expenses.filter((expense) => expense.category.id === category.id)),
          }))
          .filter(({ amountMinor }) => amountMinor > 0)
          .sort((a, b) => b.amountMinor - a.amountMinor),
        commitments: teamRequests(organization, teamId, 'PURCHASE')
          .filter(({ status }) => status === 'APPROVED')
          .sort(newestFirst)
          .map(toSummary),
      },
    };
  },

  listTeams(): Team[] {
    const { organization, member, permissions } = viewer();
    return organization.teams
      .filter(({ id }) => permissions.has('org.manage') || member.teamIds.includes(id))
      .map((team) => ({
        ...team,
        members: organization.members
          .filter(({ teamIds }) => teamIds.includes(team.id))
          .map((candidate) => ({
            user: { ...toRef(candidate), email: candidate.email },
            role: candidate.role,
            isManager: candidate.managesTeamIds.includes(team.id),
          }))
          .sort((a, b) => Number(b.isManager) - Number(a.isManager)),
      }));
  },

  listNotifications(): AppNotification[] {
    const context = viewer();
    const approvals = mockServer.listPendingApprovals().map((request) => ({
      id: `approval-${context.member.id}-${request.id}`,
      title: 'Pendiente de tu decisión',
      description: `${request.requester.name}: ${request.title}`,
      at: request.createdAt,
      requestId: request.id,
    }));
    const titles: Partial<Record<RequestStatus, string>> = {
      RETURNED: 'Te han devuelto una solicitud',
      APPROVED: 'Solicitud aprobada',
      REJECTED: 'Solicitud rechazada',
    };
    const own = context.organization.stored
      .filter((request) => request.requester.id === context.member.id)
      .flatMap((request) => {
        const title = titles[request.status];
        return title
          ? [
              {
                id: `${request.status}-${request.id}`,
                title,
                description: request.title,
                at: request.history.at(-1)?.at ?? request.createdAt,
                requestId: request.id,
              },
            ]
          : [];
      });
    return [...approvals, ...own]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 6)
      .map((notification) => ({
        ...notification,
        read: readNotifications.has(notification.id),
      }));
  },

  markNotificationsRead(ids: string[]): void {
    ids.forEach((id) => readNotifications.add(id));
  },

  getSettings(): OrganizationSettings {
    const { organization } = requirePermission('settings.manage');
    return { name: organization.name, currency: 'EUR', budgetAlertThresholds: [70, 85, 100] };
  },

  listUsers(): OrganizationUser[] {
    const { organization } = requirePermission('org.manage');
    return organization.members.map((member) => ({
      ...toRef(member),
      email: member.email,
      role: member.role,
      status: member.status,
      grantedPermissions: member.granted,
      teams: organization.teams.filter(({ id }) => member.teamIds.includes(id)),
    }));
  },

  listForms(): FormSummary[] {
    const { organization } = requirePermission('settings.manage');
    const travel = organization.categories.filter(({ id }) => id === 'travel');
    return [
      ['purchase', 'Compra general', 'PURCHASE', true, 3, 4, []] as const,
      ['expense', 'Gasto general', 'EXPENSE', true, 2, 3, []] as const,
      ['travel', 'Gasto de viaje', 'EXPENSE', false, 5, 7, travel] as const,
    ].map(([id, name, requestType, isDefault, version, fieldCount, assigned]) => ({
      id,
      name,
      requestType,
      isDefault,
      isActive: true,
      version,
      fieldCount,
      categories: [...assigned],
    }));
  },

  listApprovalRules(): ApprovalRule[] {
    const { organization } = requirePermission('settings.manage');
    return APPROVAL_RULES.map(({ name, aboveEuros, steps }) => ({
      id: name,
      name,
      isDefault: aboveEuros === null,
      aboveAmountMinor: aboveEuros === null ? null : cents(aboveEuros),
      steps: steps.map((type) => ({
        type,
        assignee:
          type === 'SPECIFIC_USER' && organization.directorId
            ? person(organization, organization.directorId)
            : null,
      })),
    }));
  },

  listAuditEvents(): AuditEvent[] {
    const { organization } = requirePermission('audit.read');
    const transitions: Record<HistoryAction, [string, RequestStatus | null, RequestStatus | null]> =
      {
        CREATED: ['creó', null, 'DRAFT'],
        SUBMITTED: ['envió', 'DRAFT', 'PENDING_APPROVAL'],
        APPROVED: ['aprobó un paso de', 'PENDING_APPROVAL', 'PENDING_APPROVAL'],
        RETURNED: ['devolvió', 'PENDING_APPROVAL', 'RETURNED'],
        REJECTED: ['rechazó', 'PENDING_APPROVAL', 'REJECTED'],
        CANCELLED: ['canceló', 'PENDING_APPROVAL', 'CANCELLED'],
        COMMENTED: ['comentó', null, null],
      };
    return organization.stored
      .flatMap((request) =>
        request.history.map((event) => {
          const [verb, fromStatus, toStatus] = transitions[event.action];
          return {
            id: event.id,
            at: event.at,
            actor: event.actor,
            summary: `${verb} SF-${request.number} · ${request.title}`,
            fromStatus,
            toStatus,
          };
        }),
      )
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 20);
  },
};

function addHistory(
  request: StoredRequest,
  action: HistoryAction,
  actor: Ref,
  comment: string | null = null,
): void {
  request.history.push({
    id: newId('event'),
    action,
    actor: toRef(actor),
    at: new Date().toISOString(),
    comment,
  });
}
