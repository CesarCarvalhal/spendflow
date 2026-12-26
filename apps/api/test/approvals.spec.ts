import { randomUUID } from 'node:crypto';
import type { RequestStatus } from '../src/generated/prisma/enums.js';
import {
  type Client,
  type Company,
  createCompany,
  type Member,
  signIn,
  startApp,
  type TestApp,
} from './support.js';

const PEOPLE = ['employee', 'manager', 'manager2', 'finance', 'director', 'outsider'] as const;
type Name = (typeof PEOPLE)[number];

let server: TestApp;
let company: Company;
let people: Record<Name, Member>;
let as: Record<Name | 'admin' | 'stranger', Client>;
let team: string;
let category: string;

const TODAY = new Date().toISOString().slice(0, 10);
const SMALL = 20_000;
const MEDIUM = 50_000;
const LARGE = 200_000;

beforeAll(async () => {
  server = await startApp();
  const [own, other] = await Promise.all([createCompany(server), createCompany(server)]);
  company = own;
  const { tenantId, admin } = company;
  people = {
    employee: await own.addPerson('EMPLOYEE'),
    manager: await own.addPerson('MANAGER'),
    manager2: await own.addPerson('MANAGER'),
    finance: await own.addPerson('EMPLOYEE', { granted: ['finance.review'] }),
    director: await own.addPerson('MANAGER'),
    outsider: await own.addPerson('MANAGER'),
  };
  const clients = await Promise.all(
    [...PEOPLE.map((name) => people[name]), admin, other.admin].map(({ email }) =>
      signIn(server, email),
    ),
  );
  as = Object.fromEntries(
    [...PEOPLE, 'admin', 'stranger'].map((name, index) => [name, clients[index]]),
  ) as typeof as;
  team = await addTeam();
  await own.addTeam({ [people.outsider.id]: true });
  category = (await as.admin.post('/categories', { name: 'Hardware' })).body.id;

  await server.db.run(tenantId, async (tx) => {
    const rule = (name: string, priority: number, aboveAmountMinor: bigint, types: string[]) =>
      tx.approvalRule.create({
        data: {
          tenantId,
          name,
          priority,
          aboveAmountMinor,
          steps: {
            create: types.map((type, index) => ({
              position: index + 1,
              type: type as 'FINANCE',
              userId: type === 'SPECIFIC_USER' ? people.director.id : null,
            })),
          },
        },
      });
    await rule('Large', 50, 100_000n, ['TEAM_MANAGER', 'FINANCE', 'SPECIFIC_USER']);
    await rule('Medium', 51, 30_000n, ['TEAM_MANAGER', 'FINANCE']);
  });
});
afterAll(() => server.app.close());

/** With enough budget, so the steps are only those of the rule. */
async function addTeam(members?: Record<string, boolean>): Promise<string> {
  const { employee, manager, manager2, admin } = { ...people, admin: company.admin };
  const teamId = await company.addTeam(
    members ?? {
      [employee.id]: false,
      [admin.id]: false,
      [manager.id]: true,
      [manager2.id]: true,
    },
  );
  await server.db.run(company.tenantId, (tx) =>
    tx.budget.create({
      data: {
        tenantId: company.tenantId,
        teamId,
        name: 'Year',
        startsOn: new Date(TODAY),
        endsOn: new Date(TODAY),
        amountMinor: 1_000_000_000n,
      },
    }),
  );
  return teamId;
}

async function draft(amountMinor: number, client = as.employee, teamId = team) {
  const { status, body } = await client.post('/requests', {
    type: 'PURCHASE',
    title: 'Monitor',
    teamId,
    categoryId: category,
    amountMinor,
    supplier: 'Shop',
    spendDate: TODAY,
  });
  expect([status, body.errors]).toEqual([201, undefined]);
  return body;
}
async function send(amountMinor: number, client = as.employee, teamId = team) {
  const { id, version } = await draft(amountMinor, client, teamId);
  const { status, body } = await client.post(`/requests/${id}/submit`, { version });
  expect(status).toBe(200);
  return body;
}

interface Pending {
  id: string;
  version: number;
  currentStep: { id: string } | null;
}
const decide = (
  client: Client,
  request: Pending,
  decision = 'APPROVE',
  comment: string | null = decision === 'APPROVE' ? null : 'Because',
) =>
  client.post(`/requests/${request.id}/decisions`, {
    version: request.version,
    stepId: request.currentStep?.id ?? randomUUID(),
    decision,
    comment,
  });
async function approve(client: Client, request: Pending) {
  const { status, body } = await decide(client, request);
  expect([status, body.code]).toEqual([200, undefined]);
  return body;
}

const stepStatuses = (request: { steps: { status: string }[] }) =>
  request.steps.map(({ status }) => status);
const noticesAbout = async (client: Client, requestId: string): Promise<string[]> => {
  const { body } = await client.get('/notifications?pageSize=100');
  return body.items
    .filter((notice: { requestId: string }) => notice.requestId === requestId)
    .map(({ type }: { type: string }) => type);
};
const isInInbox = async (client: Client, id: string, scope = 'mine'): Promise<boolean> => {
  const { body } = await client.get(`/approvals?pageSize=100&scope=${scope}`);
  return body.items.some((item: { id: string }) => item.id === id);
};

describe('approving', () => {
  test('goes step by step until the last one', async () => {
    const sent = await send(LARGE);
    const second = await approve(as.manager, sent);
    expect(second).toMatchObject({
      status: 'PENDING_APPROVAL',
      currentStep: { type: 'FINANCE' },
      allowedActions: ['comment'],
    });
    expect(second.steps[0]).toMatchObject({
      status: 'APPROVED',
      decidedBy: { id: people.manager.id },
      decidedAt: expect.any(String),
    });
    const third = await approve(as.finance, second);
    expect(third.currentStep).toMatchObject({
      type: 'SPECIFIC_USER',
      assignee: { id: people.director.id },
    });
    const done = await approve(as.director, third);
    expect(done).toMatchObject({ status: 'APPROVED', currentStep: null });
    expect(stepStatuses(done)).toEqual(['APPROVED', 'APPROVED', 'APPROVED']);

    expect(await noticesAbout(as.finance, sent.id)).toEqual(['APPROVAL_REQUESTED']);
    expect(await noticesAbout(as.director, sent.id)).toEqual(['APPROVAL_REQUESTED']);
    expect(await noticesAbout(as.employee, sent.id)).toEqual(['REQUEST_APPROVED']);
    expect(await noticesAbout(as.admin, sent.id)).toEqual([]);
  });

  test('nobody decides out of turn', async () => {
    const sent = await send(LARGE);
    for (const client of [as.finance, as.director]) {
      const { status, body } = await decide(client, sent);
      expect([status, body.code]).toEqual([403, 'FORBIDDEN']);
    }
    const later = { ...sent, currentStep: { id: sent.steps[1].id } };
    const { status, body } = await decide(as.manager, later);
    expect([status, body.code]).toEqual([409, 'VERSION_CONFLICT']);
  });
});

describe('returning and rejecting', () => {
  test('need a comment', async () => {
    const sent = await send(SMALL);
    for (const decision of ['RETURN', 'REJECT']) {
      for (const comment of [null, '   ']) {
        const { status, body } = await decide(as.manager, sent, decision, comment);
        expect([status, body.errors]).toEqual([400, [{ path: 'comment', code: 'required' }]]);
      }
    }
  });

  test('a returned request goes back, and its next round starts from the first step', async () => {
    const sent = await send(MEDIUM);
    const second = await approve(as.manager, sent);
    const { body: returned } = await decide(as.finance, second, 'RETURN', 'Which model?');
    expect(returned).toMatchObject({ status: 'RETURNED', currentStep: null });
    expect(stepStatuses(returned)).toEqual(['APPROVED', 'RETURNED']);
    expect(await noticesAbout(as.employee, sent.id)).toEqual(['REQUEST_RETURNED']);
    expect((await decide(as.finance, returned)).body.code).toBe('INVALID_TRANSITION');

    const own = await as.employee.get(`/requests/${sent.id}`);
    expect(own.body.allowedActions).toEqual(['edit', 'submit', 'cancel', 'comment']);
    const { body: again } = await as.employee.post(`/requests/${sent.id}/submit`, {
      version: returned.version,
    });
    expect(again).toMatchObject({ round: 2, currentStep: { type: 'TEAM_MANAGER' } });
    // Deciding in the first round does not count in the second.
    expect(await isInInbox(as.manager, sent.id)).toBe(true);
    const done = await approve(as.finance, await approve(as.manager, again));
    expect(done.status).toBe('APPROVED');
    expect(stepStatuses(done)).toEqual(['APPROVED', 'RETURNED', 'APPROVED', 'APPROVED']);
  });

  test('a rejected request is final and skips the rest', async () => {
    const sent = await send(LARGE);
    const { body } = await decide(as.manager, sent, 'REJECT', 'Not this year');
    expect(body).toMatchObject({ status: 'REJECTED', allowedActions: ['comment'] });
    expect(stepStatuses(body)).toEqual(['REJECTED', 'SKIPPED', 'SKIPPED']);
    expect(await noticesAbout(as.employee, sent.id)).toEqual(['REQUEST_REJECTED']);
    expect(await noticesAbout(as.finance, sent.id)).toEqual([]);
    const own = await as.employee.get(`/requests/${sent.id}`);
    expect(own.body.allowedActions).toEqual(['comment']);
  });
});

describe('separation of duties', () => {
  test('nobody decides their own request, not even an admin', async () => {
    for (const [client, other] of [
      [as.manager, as.manager2],
      [as.admin, as.manager],
    ] as const) {
      const teamId = await addTeam({
        [people.manager.id]: true,
        [people.manager2.id]: true,
        [company.admin.id]: true,
      });
      const sent = await send(SMALL, client, teamId);
      expect(sent.allowedActions).toEqual(['cancel', 'comment']);
      expect(await isInInbox(client, sent.id, 'all')).toBe(false);
      const { status, body } = await decide(client, sent);
      expect([status, body.code]).toEqual([403, 'SELF_APPROVAL_FORBIDDEN']);
      expect((await approve(other, sent)).status).toBe('APPROVED');
    }
  });

  test('nobody decides two steps of a round, not even an admin', async () => {
    const both = await company.addPerson('MANAGER', { granted: ['finance.review'] });
    const client = await signIn(server, both.email);
    const teamId = await addTeam({ [people.employee.id]: false, [both.id]: true });
    for (const person of [client, as.admin]) {
      const second = await approve(person, await send(MEDIUM, as.employee, teamId));
      expect(second.allowedActions).toEqual(['comment']);
      expect(await isInInbox(person, second.id, 'all')).toBe(false);
      const { status, body } = await decide(person, second);
      expect([status, body.code]).toEqual([403, 'DUPLICATE_APPROVER']);
    }
  });

  test('an admin can step in for somebody else, and it leaves a trace', async () => {
    const sent = await send(LARGE);
    expect(sent.steps).toHaveLength(3);
    expect([
      await isInInbox(as.admin, sent.id),
      await isInInbox(as.admin, sent.id, 'all'),
      // Asking for more does not give more to the rest.
      await isInInbox(as.finance, sent.id, 'all'),
    ]).toEqual([false, true, false]);
    await approve(as.admin, sent);
    const { body } = await as.admin.get(`/audit-events?entityId=${sent.id}`);
    expect(body.items[0]).toMatchObject({
      action: 'request.approved',
      fromStatus: 'PENDING_APPROVAL',
      toStatus: 'PENDING_APPROVAL',
      actor: { id: company.admin.id },
      data: { round: 1, position: 1, asAdmin: true },
    });
  });

  test('when nobody else can decide, admins are told', async () => {
    const teamId = await addTeam({ [people.manager.id]: true });
    const sent = await send(SMALL, as.manager, teamId);
    expect(await noticesAbout(as.admin, sent.id)).toEqual(['APPROVAL_REQUESTED']);
  });

  test('losing the role or the team takes the decision away', async () => {
    const person = await company.addPerson('MANAGER');
    const client = await signIn(server, person.email);
    const teamId = await addTeam({ [people.employee.id]: false, [person.id]: true });
    const sent = await send(SMALL, as.employee, teamId);
    expect(await isInInbox(client, sent.id)).toBe(true);
    await as.admin.delete(`/teams/${teamId}/members/${person.id}`);
    expect(await isInInbox(client, sent.id)).toBe(false);
    expect((await decide(client, sent)).status).toBe(404);
  });
});

describe('two people at the same time', () => {
  test('only one decision counts', async () => {
    for (const amount of [SMALL, MEDIUM]) {
      const sent = await send(amount);
      const replies = await Promise.all([
        decide(as.manager, sent),
        decide(as.manager2, sent, 'REJECT'),
      ]);
      expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
      expect(replies.find(({ status }) => status === 409)?.body.code).toBe('VERSION_CONFLICT');
      const { body } = await as.admin.get(`/requests/${sent.id}`);
      expect(body.steps.filter(({ decidedBy }: { decidedBy: unknown }) => decidedBy)).toHaveLength(
        1,
      );
      const { body: history } = await as.admin.get(`/requests/${sent.id}/history`);
      expect(history.total).toBe(3);
    }
  });

  test('two clicks approve one step, not two', async () => {
    const sent = await send(LARGE);
    const replies = await Promise.all(Array.from({ length: 5 }, () => decide(as.admin, sent)));
    expect(replies.filter(({ status }) => status === 200)).toHaveLength(1);
    const { body } = await as.admin.get(`/requests/${sent.id}`);
    expect(stepStatuses(body)).toEqual(['APPROVED', 'ACTIVE', 'WAITING']);
  });

  test('cancelling and approving never mix', async () => {
    const sent = await send(SMALL);
    const replies = await Promise.all([
      as.employee.post(`/requests/${sent.id}/cancel`, { version: sent.version }),
      decide(as.manager, sent),
    ]);
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
    const { body } = await as.admin.get(`/requests/${sent.id}`);
    expect([
      ['CANCELLED', 'SKIPPED'],
      ['APPROVED', 'APPROVED'],
    ]).toContainEqual([body.status, body.steps[0].status]);
  });
});

describe('comments', () => {
  test('reach the requester and whoever took part, and stay in the history', async () => {
    const second = await approve(as.manager, await send(MEDIUM));
    const url = `/requests/${second.id}/comments`;
    const { status, body } = await as.finance.post(url, { body: ' Is it urgent?\nThanks ' });
    expect([status, body.body]).toEqual([201, 'Is it urgent?\nThanks']);
    expect(await noticesAbout(as.manager, second.id)).toContain('REQUEST_COMMENTED');
    expect(await noticesAbout(as.finance, second.id)).not.toContain('REQUEST_COMMENTED');
    await as.employee.post(url, { body: 'Yes' });
    expect(await noticesAbout(as.finance, second.id)).toContain('REQUEST_COMMENTED');
    expect(await noticesAbout(as.manager2, second.id)).not.toContain('REQUEST_COMMENTED');

    await decide(as.finance, second, 'RETURN', 'Add the quote');
    const { body: history } = await as.employee.get(`/requests/${second.id}/history`);
    expect(
      history.items.map(({ action, comment }: Record<string, unknown>) => [action, comment]),
    ).toEqual([
      ['request.returned', 'Add the quote'],
      ['request.commented', 'Yes'],
      ['request.commented', 'Is it urgent?\nThanks'],
      ['request.approved', null],
      ['request.submitted', null],
      ['request.created', null],
    ]);
  });

  test('need text and a request that was sent', async () => {
    const { id } = await draft(SMALL);
    const reply = await as.employee.post(`/requests/${id}/comments`, { body: 'Hello' });
    expect([reply.status, reply.body.code]).toEqual([409, 'INVALID_TRANSITION']);
    const sent = await send(SMALL);
    for (const body of ['', '  ', 'a'.repeat(2001), null]) {
      expect((await as.employee.post(`/requests/${sent.id}/comments`, { body })).status).toBe(400);
    }
  });
});

describe('who can do what', () => {
  const ALL = ['approve', 'reject', 'return'];
  const PENDING_OWNER = ['cancel', 'comment'];
  const OPEN_OWNER = ['edit', 'submit', 'cancel'];
  /** The current step belongs to the managers of the team. `null`: they cannot see it. */
  const TABLE: Record<
    RequestStatus,
    Record<'employee' | 'manager' | 'finance' | 'admin' | 'outsider' | 'stranger', string[] | null>
  > = {
    DRAFT: {
      employee: OPEN_OWNER,
      manager: null,
      finance: null,
      admin: [],
      outsider: null,
      stranger: null,
    },
    PENDING_APPROVAL: {
      employee: PENDING_OWNER,
      manager: [...ALL, 'comment'],
      finance: ['comment'],
      admin: [...ALL, 'comment'],
      outsider: null,
      stranger: null,
    },
    RETURNED: {
      employee: [...OPEN_OWNER, 'comment'],
      manager: ['comment'],
      finance: ['comment'],
      admin: ['comment'],
      outsider: null,
      stranger: null,
    },
    // A purchase without expenses can still be called off.
    APPROVED: {
      employee: ['cancel', 'comment'],
      manager: ['comment'],
      finance: ['cancel', 'comment'],
      admin: ['cancel', 'comment'],
      outsider: null,
      stranger: null,
    },
    ...(Object.fromEntries(
      ['REJECTED', 'CANCELLED', 'CLOSED'].map((status) => [
        status,
        {
          employee: ['comment'],
          manager: ['comment'],
          finance: ['comment'],
          admin: ['comment'],
          outsider: null,
          stranger: null,
        },
      ]),
    ) as Record<'REJECTED' | 'CANCELLED' | 'CLOSED', any>),
  };

  test.each(Object.keys(TABLE) as RequestStatus[])('%s', async (status) => {
    const request = status === 'DRAFT' ? await draft(SMALL) : await send(SMALL);
    if (status !== 'DRAFT' && status !== 'PENDING_APPROVAL') {
      await server.db.run(company.tenantId, async (tx) => {
        const where = { requestId: request.id };
        await tx.approvalStep.updateMany({ where, data: { status: 'SKIPPED' } });
        await tx.request.update({ where: { id: request.id }, data: { status } });
      });
    }
    for (const [name, expected] of Object.entries(TABLE[status])) {
      const client = as[name as keyof typeof as];
      const { status: code, body } = await client.get(`/requests/${request.id}`);
      expect([name, code, body.allowedActions]).toEqual([
        name,
        expected ? 200 : 404,
        expected ?? undefined,
      ]);
      const canDecide = expected?.includes('approve') ?? false;
      if (name !== 'employee') {
        expect([name, await isInInbox(client, request.id, 'all')]).toEqual([name, canDecide]);
      }
      // What the buttons say is what the server does.
      if (!canDecide) {
        const denied = await decide(client, request);
        expect([name, denied.status >= 403 && denied.status <= 409]).toEqual([name, true]);
      }
      const comment = await client.post(`/requests/${request.id}/comments`, { body: 'Hi' });
      expect([name, comment.status]).toEqual([
        name,
        !expected ? 404 : expected.includes('comment') ? 201 : 409,
      ]);
    }
  });

  test('the inbox is only for people who can decide', async () => {
    expect((await as.employee.get('/approvals')).status).toBe(403);
    expect((await as.manager.get('/approvals?scope=other')).status).toBe(400);
  });
});
