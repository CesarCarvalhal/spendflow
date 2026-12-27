import { randomUUID } from 'node:crypto';
import {
  type Client,
  type Company,
  createCompany,
  type Member,
  signIn,
  startApp,
  type TestApp,
} from './support.js';

const PEOPLE = ['employee', 'manager', 'manager2', 'finance', 'finance2', 'planner'] as const;
type Name = (typeof PEOPLE)[number];

let server: TestApp;
let company: Company;
let people: Record<Name, Member>;
let as: Record<Name | 'admin' | 'stranger', Client>;
let category: string;
let travel: string;

const TODAY = new Date().toISOString().slice(0, 10);
const YEAR = TODAY.slice(0, 4);

beforeAll(async () => {
  server = await startApp();
  const [own, other] = await Promise.all([createCompany(server), createCompany(server)]);
  company = own;
  people = {
    employee: await own.addPerson('EMPLOYEE'),
    manager: await own.addPerson('MANAGER'),
    manager2: await own.addPerson('MANAGER'),
    finance: await own.addPerson('EMPLOYEE', { granted: ['finance.review'] }),
    finance2: await own.addPerson('EMPLOYEE', { granted: ['finance.review'] }),
    planner: await own.addPerson('EMPLOYEE', { granted: ['budgets.manage'] }),
  };
  const clients = await Promise.all(
    [...PEOPLE.map((name) => people[name]), own.admin, other.admin].map(({ email }) =>
      signIn(server, email),
    ),
  );
  as = Object.fromEntries(
    [...PEOPLE, 'admin', 'stranger'].map((name, index) => [name, clients[index]]),
  ) as typeof as;
  category = (await as.admin.post('/categories', { name: 'Hardware' })).body.id;
  travel = (await as.admin.post('/categories', { name: 'Travel' })).body.id;
  // From 1000 euros finance also decides, before the manager.
  await server.db.run(own.tenantId, (tx) =>
    tx.approvalRule.create({
      data: {
        tenantId: own.tenantId,
        name: 'Finance first',
        priority: 50,
        aboveAmountMinor: 100_000n,
        steps: {
          create: [
            { position: 1, type: 'FINANCE' },
            { position: 2, type: 'TEAM_MANAGER' },
          ],
        },
      },
    }),
  );
});
afterAll(() => server.app.close());

const addTeam = () =>
  company.addTeam({
    [people.employee.id]: false,
    [people.manager.id]: true,
    [people.manager2.id]: true,
  });

const createBudget = (teamId: string, amountMinor: number, changes: object = {}) =>
  as.planner.post('/budgets', {
    teamId,
    name: YEAR,
    startsOn: `${YEAR}-01-01`,
    endsOn: `${YEAR}-12-31`,
    amountMinor,
    ...changes,
  });

/** A team of its own for each test, so amounts never mix. */
async function setUp(amountMinor: number) {
  const teamId = await addTeam();
  const { status, body } = await createBudget(teamId, amountMinor);
  expect([status, body.code]).toEqual([201, undefined]);
  const totals = async () => {
    const { body: budget } = await as.admin.get(`/budgets/${body.id}`);
    return [budget.committedMinor, budget.consumedMinor, budget.availableMinor];
  };
  return { teamId, budgetId: body.id as string, totals };
}

async function send(teamId: string, amountMinor: number, changes: object = {}) {
  const { status, body } = await as.employee.post('/requests', {
    type: 'PURCHASE',
    title: 'Monitor',
    teamId,
    categoryId: category,
    amountMinor,
    supplier: 'Shop',
    spendDate: TODAY,
    ...changes,
  });
  expect([status, body.errors]).toEqual([201, undefined]);
  const sent = await as.employee.post(`/requests/${body.id}/submit`, { version: body.version });
  expect([sent.status, sent.body.code]).toEqual([200, undefined]);
  return sent.body;
}

interface Pending {
  id: string;
  version: number;
  currentStep: { id: string };
}
const decide = (client: Client, request: Pending, changes: object = {}) =>
  client.post(`/requests/${request.id}/decisions`, {
    version: request.version,
    stepId: request.currentStep.id,
    decision: 'APPROVE',
    ...changes,
  });
async function approve(client: Client, request: Pending, changes: object = {}) {
  const { status, body } = await decide(client, request, changes);
  expect([status, body.code]).toEqual([200, undefined]);
  return body;
}
const buy = async (teamId: string, amountMinor: number) =>
  approve(as.manager, await send(teamId, amountMinor));
const sendExpense = (teamId: string, amountMinor: number, purchaseId?: string, more = {}) =>
  send(teamId, amountMinor, { type: 'EXPENSE', purchaseId, ...more });

const act = (client: Client, action: string, { id, version }: Pending, comment?: string) =>
  client.post(`/requests/${id}/${action}`, { version, ...(comment && { comment }) });
const refresh = async ({ id }: { id: string }) => (await as.admin.get(`/requests/${id}`)).body;
const entriesOf = async (budgetId: string): Promise<[string, number][]> => {
  const { body } = await as.finance.get(`/budgets/${budgetId}/entries`);
  return body.items
    .map(({ type, amountMinor }: { type: string; amountMinor: number }) => [type, amountMinor])
    .reverse();
};
const noticesAbout = async (client: Client, id: string) => {
  const { body } = await client.get('/notifications?pageSize=100');
  return body.items.filter(
    (notice: { requestId: string; budgetId: string }) =>
      notice.requestId === id || notice.budgetId === id,
  );
};

describe('approving moves the budget', () => {
  test('a purchase commits only with its last approval, and an expense consumes', async () => {
    const { teamId, budgetId, totals } = await setUp(1_000_000);
    const purchase = await send(teamId, 150_000);
    expect(await totals()).toEqual([0, 0, 1_000_000]);
    expect((await as.admin.get(`/budgets/${budgetId}`)).body.pendingMinor).toBe(150_000);
    const halfway = await approve(as.finance, purchase);
    expect(await totals()).toEqual([0, 0, 1_000_000]);
    const done = await approve(as.manager, halfway);
    expect(done).toMatchObject({ status: 'APPROVED', committedMinor: 150_000 });
    expect(await totals()).toEqual([150_000, 0, 850_000]);

    await approve(as.manager, await sendExpense(teamId, 20_000));
    expect(await totals()).toEqual([150_000, 20_000, 830_000]);
    expect((await as.admin.get(`/budgets/${budgetId}`)).body.pendingMinor).toBe(0);
    expect(await entriesOf(budgetId)).toEqual([
      ['COMMIT', 150_000],
      ['CONSUME', 20_000],
    ]);
  });

  test('returning, rejecting and cancelling before that leave nothing behind', async () => {
    const { teamId, budgetId, totals } = await setUp(100_000);
    for (const decision of ['RETURN', 'REJECT']) {
      const body = await approve(as.manager, await send(teamId, 5_000), {
        decision,
        comment: 'No',
      });
      expect(body.committedMinor).toBeNull();
    }
    const sent = await send(teamId, 5_000);
    expect((await act(as.employee, 'cancel', sent)).status).toBe(200);
    expect(await totals()).toEqual([0, 0, 100_000]);
    expect(await entriesOf(budgetId)).toEqual([]);
  });

  test.each([
    { expense: 40_000, release: 40_000, after: [60_000, 40_000, 100_000] },
    { expense: 100_000, release: 100_000, after: [0, 100_000, 100_000] },
    { expense: 115_000, release: 100_000, after: [0, 115_000, 85_000] },
  ])('an expense of $expense replaces what its purchase committed', async (row) => {
    const { teamId, budgetId, totals } = await setUp(200_000);
    const purchase = await buy(teamId, 100_000);
    let expense = await sendExpense(teamId, row.expense, purchase.id);
    if (expense.currentStep.type === 'FINANCE') expense = await approve(as.finance, expense);
    await approve(as.manager, expense);
    expect(await totals()).toEqual(row.after);
    expect(await entriesOf(budgetId)).toEqual([
      ['COMMIT', 100_000],
      ['RELEASE', row.release],
      ['CONSUME', row.expense],
    ]);
  });

  test('an expense of another year goes to the budget of its purchase', async () => {
    const { teamId, totals } = await setUp(100_000);
    const purchase = await buy(teamId, 50_000);
    const spendDate = `${Number(YEAR) - 1}-12-30`;
    const sent = await sendExpense(teamId, 50_000, purchase.id, { spendDate });
    expect(sent.budget).toMatchObject({ neededMinor: 0, status: 'SUFFICIENT' });
    await approve(as.manager, sent);
    expect(await totals()).toEqual([0, 50_000, 50_000]);
  });
});

describe('without enough money', () => {
  test('finance authorizes the exact amount that is missing, and explains why', async () => {
    const { teamId, totals } = await setUp(10_000);
    const sent = await send(teamId, 30_000);
    expect(sent.steps.map(({ type, origin }: Record<string, string>) => [type, origin])).toEqual([
      ['TEAM_MANAGER', 'RULE'],
      ['FINANCE', 'BUDGET'],
    ]);
    const inFinance = await approve(as.manager, sent);
    expect(inFinance.budget).toMatchObject({ status: 'INSUFFICIENT', missingMinor: 20_000 });

    const plain = await decide(as.finance, inFinance);
    expect([plain.status, plain.body.code]).toEqual([409, 'BUDGET_EXCEEDED']);
    const less = { authorizedOverrunMinor: 19_999, comment: 'Urgent' };
    expect((await decide(as.finance, inFinance, less)).body.code).toBe('BUDGET_EXCEEDED');
    const silent = await decide(as.finance, inFinance, { authorizedOverrunMinor: 20_000 });
    expect(silent.body.errors).toEqual([{ path: 'comment', code: 'required' }]);
    expect(await totals()).toEqual([0, 0, 10_000]);

    // Accepting more than needed only leaves on record what was needed.
    const done = await approve(as.finance, inFinance, {
      authorizedOverrunMinor: 25_000,
      comment: 'Urgent',
    });
    expect(done.status).toBe('APPROVED');
    expect(done.steps[1].authorizedOverrunMinor).toBe(20_000);
    expect(await totals()).toEqual([30_000, 0, -20_000]);
  });

  test('only a finance step can authorize it', async () => {
    const { teamId } = await setUp(10_000);
    const sent = await send(teamId, 30_000);
    const change = { authorizedOverrunMinor: 20_000, comment: 'Please' };
    const { status, body } = await decide(as.manager, sent, change);
    expect([status, body.errors]).toEqual([
      400,
      [{ path: 'authorizedOverrunMinor', code: 'notAllowed' }],
    ]);
  });

  test('a manager is never stuck: the request moves on to finance', async () => {
    const { teamId, totals } = await setUp(50_000);
    const [first, second] = [await send(teamId, 40_000), await send(teamId, 40_000)];
    expect(second.steps).toHaveLength(1);
    await approve(as.manager, first);
    const moved = await approve(as.manager2, second);
    expect(moved).toMatchObject({ status: 'PENDING_APPROVAL', currentStep: { type: 'FINANCE' } });
    expect(moved.steps[1]).toMatchObject({ origin: 'BUDGET', status: 'ACTIVE' });
    expect(await totals()).toEqual([40_000, 0, 10_000]);
    expect(await noticesAbout(as.finance, second.id)).toHaveLength(1);
  });

  test('if more is missing at the end, the same finance person reviews it again', async () => {
    const { teamId, totals } = await setUp(100_000);
    const big = await send(teamId, 150_000);
    const authorize = (missing: number) => ({ authorizedOverrunMinor: missing, comment: 'Yes' });
    const authorized = await approve(as.finance, big, authorize(50_000));
    await approve(as.manager, await sendExpense(teamId, 10_000));

    const back = await approve(as.manager, authorized);
    expect(back).toMatchObject({ status: 'PENDING_APPROVAL', currentStep: { type: 'FINANCE' } });
    expect(back.budget.missingMinor).toBe(60_000);
    // Deciding as finance does not count against them, deciding as manager does.
    const inbox = async (client: Client) =>
      (await client.get('/approvals?pageSize=100')).body.items.some(
        ({ id }: { id: string }) => id === big.id,
      );
    expect([await inbox(as.finance), await inbox(as.finance2)]).toEqual([true, true]);
    expect(await noticesAbout(as.finance, big.id)).toHaveLength(2);
    const done = await approve(as.finance, back, authorize(60_000));
    expect(done.status).toBe('APPROVED');
    expect(await totals()).toEqual([150_000, 10_000, -60_000]);
  });

  test('an authorization covers the request until the end when nothing changes', async () => {
    const { teamId, totals } = await setUp(100_000);
    const big = await send(teamId, 150_000);
    const next = await approve(as.finance, big, { authorizedOverrunMinor: 50_000, comment: 'Ok' });
    expect((await approve(as.manager, next)).status).toBe('APPROVED');
    expect(await totals()).toEqual([150_000, 0, -50_000]);
  });

  test('without a budget nothing is approved until somebody creates it', async () => {
    const teamId = await addTeam();
    const inFinance = await approve(as.manager, await send(teamId, 5_000));
    expect(inFinance.budget.status).toBe('MISSING');
    const denied = await decide(as.finance, inFinance);
    expect([denied.status, denied.body.code]).toEqual([409, 'BUDGET_NOT_FOUND']);
    await createBudget(teamId, 5_000);
    expect((await approve(as.finance, inFinance)).status).toBe('APPROVED');
  });
});

describe('several people at the same time', () => {
  test('approvals never spend the same money twice', async () => {
    const { teamId, budgetId, totals } = await setUp(100_000);
    const sent = [];
    for (let index = 0; index < 6; index++) sent.push(await send(teamId, 30_000));
    const replies = await Promise.all(
      sent.map((request, index) => decide(index % 2 ? as.manager : as.manager2, request)),
    );
    expect(replies.map(({ status }) => status)).toEqual(Array(6).fill(200));
    const statuses = replies.map(({ body }) => body.status).sort();
    expect(statuses).toEqual([...Array(3).fill('APPROVED'), ...Array(3).fill('PENDING_APPROVAL')]);
    expect(await totals()).toEqual([90_000, 0, 10_000]);
    expect(await entriesOf(budgetId)).toHaveLength(3);
  });

  test('two expenses share what their purchase committed only once', async () => {
    const { teamId, totals } = await setUp(200_000);
    const purchase = await buy(teamId, 100_000);
    const expenses = [
      await sendExpense(teamId, 70_000, purchase.id),
      await sendExpense(teamId, 70_000, purchase.id),
    ] as const;
    const replies = await Promise.all([
      decide(as.manager, expenses[0]),
      decide(as.manager2, expenses[1]),
    ]);
    expect(replies.map(({ body }) => body.status)).toEqual(['APPROVED', 'APPROVED']);
    expect(await totals()).toEqual([0, 140_000, 60_000]);
  });

  test('cancelling a purchase and sending its expense never both happen', async () => {
    const { teamId, totals } = await setUp(100_000);
    for (let attempt = 0; attempt < 4; attempt++) {
      const purchase = await buy(teamId, 10_000);
      const { body: draft } = await as.employee.post('/requests', {
        type: 'EXPENSE',
        title: 'Invoice',
        teamId,
        categoryId: category,
        amountMinor: 10_000,
        supplier: 'Shop',
        spendDate: TODAY,
        purchaseId: purchase.id,
      });
      const [cancelled, sent] = await Promise.all([
        act(as.finance, 'cancel', purchase, 'Not needed'),
        act(as.employee, 'submit', draft),
      ]);
      expect([
        [200, 'PURCHASE_NOT_AVAILABLE'],
        ['PURCHASE_HAS_EXPENSES', 200],
      ]).toContainEqual([cancelled.body.code ?? cancelled.status, sent.body.code ?? sent.status]);
      if (sent.status === 200) await approve(as.manager, sent.body);
    }
    const [committed, consumed, available] = await totals();
    expect([committed, (consumed ?? 0) + (available ?? 0)]).toEqual([0, 100_000]);
  });

  test('lowering the amount waits for the approvals', async () => {
    const { teamId, budgetId, totals } = await setUp(100_000);
    const sent = await send(teamId, 60_000);
    const [approved, lowered] = await Promise.all([
      decide(as.manager, sent),
      as.planner.patch(`/budgets/${budgetId}`, { amountMinor: 50_000 }),
    ]);
    expect(approved.status).toBe(200);
    const [committed, , available] = await totals();
    // Either it was lowered first and finance has the last word, or it could not be lowered.
    expect([
      [200, 0, 50_000],
      [409, 60_000, 40_000],
    ]).toContainEqual([lowered.status, committed, available]);
  });
});

describe('closing and cancelling a purchase', () => {
  test('closing gives back what was not spent, and waits for pending expenses', async () => {
    const { teamId, budgetId, totals } = await setUp(100_000);
    const purchase = await buy(teamId, 50_000);
    const early = await act(as.finance, 'close', purchase);
    expect([early.status, early.body.code]).toEqual([409, 'INVALID_TRANSITION']);

    const first = await sendExpense(teamId, 20_000, purchase.id);
    const waiting = await act(as.finance, 'close', purchase);
    expect([waiting.status, waiting.body.code]).toEqual([409, 'PURCHASE_HAS_PENDING_EXPENSES']);
    expect((await as.finance.get(`/requests/${purchase.id}`)).body.allowedActions).toEqual([
      'comment',
    ]);
    await approve(as.manager, first);
    const ready = (await as.finance.get(`/requests/${purchase.id}`)).body;
    expect(ready).toMatchObject({ committedMinor: 30_000, allowedActions: ['close', 'comment'] });
    expect((await refresh(purchase)).allowedActions).toContain('close');

    const { body: closed } = await act(as.finance, 'close', purchase);
    expect(closed).toMatchObject({ status: 'CLOSED', committedMinor: null });
    expect(await totals()).toEqual([0, 20_000, 80_000]);
    expect((await entriesOf(budgetId)).at(-1)).toEqual(['RELEASE', 30_000]);
    expect((await act(as.finance, 'close', closed)).body.code).toBe('INVALID_TRANSITION');

    const late = await as.employee.post('/requests', {
      type: 'EXPENSE',
      title: 'Late',
      teamId,
      categoryId: category,
      amountMinor: 1_000,
      supplier: 'Shop',
      spendDate: TODAY,
      purchaseId: purchase.id,
    });
    expect((await act(as.employee, 'submit', late.body)).body.code).toBe('PURCHASE_NOT_AVAILABLE');
    const { body: linked } = await as.finance.get(`/requests?purchaseId=${purchase.id}`);
    expect(linked.items.map(({ id }: { id: string }) => id)).toEqual([first.id]);
  });

  test('without expenses, the requester or finance cancel it and explain why', async () => {
    const { teamId, totals } = await setUp(100_000);
    for (const client of [as.employee, as.finance]) {
      const purchase = await buy(teamId, 50_000);
      const silent = await act(client, 'cancel', purchase);
      expect(silent.body.errors).toEqual([{ path: 'comment', code: 'required' }]);
      expect((await act(as.manager, 'cancel', purchase, 'No')).status).toBe(403);
      expect(await totals()).toEqual([50_000, 0, 50_000]);
      const { body } = await act(client, 'cancel', purchase, 'Out of stock');
      expect(body).toMatchObject({ status: 'CANCELLED', allowedActions: ['comment'] });
      expect(await totals()).toEqual([0, 0, 100_000]);
      const { body: history } = await as.employee.get(`/requests/${purchase.id}/history`);
      expect(history.items[0]).toMatchObject({
        action: 'request.cancelled',
        fromStatus: 'APPROVED',
        comment: 'Out of stock',
      });
      const notices = await noticesAbout(as.employee, purchase.id);
      expect(notices.map(({ type }: { type: string }) => type)).toEqual(
        client === as.finance ? ['REQUEST_COMMENTED', 'REQUEST_APPROVED'] : ['REQUEST_APPROVED'],
      );
    }
  });

  test('with expenses it cannot be cancelled, and only finance closes', async () => {
    const { teamId } = await setUp(100_000);
    const purchase = await buy(teamId, 50_000);
    const expense = await sendExpense(teamId, 50_000, purchase.id);
    const cancel = () => act(as.employee, 'cancel', purchase, 'No');
    expect((await cancel()).body.code).toBe('PURCHASE_HAS_EXPENSES');
    await approve(as.manager, expense);
    expect((await cancel()).body.code).toBe('PURCHASE_HAS_EXPENSES');
    expect((await act(as.employee, 'close', purchase)).status).toBe(403);
    expect((await act(as.manager, 'close', purchase)).status).toBe(403);
    expect((await act(as.stranger, 'close', purchase)).status).toBe(404);
    expect((await act(as.stranger, 'cancel', purchase, 'No')).status).toBe(404);
    // Nothing left to give back, but it still closes.
    expect((await act(as.finance, 'close', purchase)).body.status).toBe('CLOSED');
  });
});

describe('alerts', () => {
  test('one notice with the highest threshold crossed, to managers and planners', async () => {
    const { teamId, budgetId } = await setUp(100_000);
    const thresholds = async (client: Client) =>
      (await noticesAbout(client, budgetId)).map(
        ({ data }: { data: { threshold: number } }) => data.threshold,
      );
    const reached = async () => (await as.admin.get(`/budgets/${budgetId}`)).body.reachedThreshold;
    await approve(as.manager, await sendExpense(teamId, 69_999));
    expect([await thresholds(as.manager2), await reached()]).toEqual([[], null]);
    await approve(as.manager, await sendExpense(teamId, 20_000));
    expect([await thresholds(as.manager2), await reached()]).toEqual([[85], 85]);
    await approve(as.manager, await sendExpense(teamId, 1_000));
    expect(await thresholds(as.manager2)).toEqual([85]);
    await approve(as.manager, await sendExpense(teamId, 9_001));
    for (const client of [as.manager2, as.planner, as.admin]) {
      expect(await thresholds(client)).toEqual([100, 85]);
    }
    // Neither who approved it nor the rest of the team.
    expect([await thresholds(as.manager), await thresholds(as.employee)]).toEqual([[], []]);
  });

  test('a commitment does not count as consumption', async () => {
    const { teamId, budgetId } = await setUp(10_000);
    await buy(teamId, 10_000);
    expect(await noticesAbout(as.planner, budgetId)).toEqual([]);
  });
});

describe('managing budgets', () => {
  test('a team has one budget for each day, also when two arrive together', async () => {
    const teamId = await addTeam();
    const replies = await Promise.all([createBudget(teamId, 1_000), createBudget(teamId, 2_000)]);
    expect(replies.map(({ status }) => status).sort()).toEqual([201, 409]);
    const touching = { startsOn: `${YEAR}-12-31`, endsOn: `${Number(YEAR) + 1}-12-31` };
    expect((await createBudget(teamId, 1, touching)).body.code).toBe('BUDGET_OVERLAP');
    const next = { startsOn: `${Number(YEAR) + 1}-01-01`, endsOn: `${Number(YEAR) + 1}-12-31` };
    const { status, body } = await createBudget(teamId, 0, next);
    expect(status).toBe(201);
    const back = await as.planner.patch(`/budgets/${body.id}`, { startsOn: `${YEAR}-12-01` });
    expect(back.body.code).toBe('BUDGET_OVERLAP');
  });

  test('checks the data', async () => {
    const teamId = await addTeam();
    const errors = async (changes: object) => (await createBudget(teamId, 1, changes)).body.errors;
    expect(await errors({ endsOn: '2020-01-01' })).toEqual([
      { path: 'endsOn', code: 'beforeStart' },
    ]);
    expect(await errors({ teamId: randomUUID() })).toEqual([
      { path: 'teamId', code: 'notAvailable' },
    ]);
    for (const changes of [{ amountMinor: -1 }, { startsOn: '2027-02-30' }, { name: ' ' }]) {
      expect((await createBudget(teamId, 1, changes)).status).toBe(400);
    }
  });

  test('with entries, the period stays and the amount covers what is used', async () => {
    const { teamId, budgetId } = await setUp(100_000);
    const change = (body: object) => as.planner.patch(`/budgets/${budgetId}`, body);
    expect((await change({ endsOn: `${YEAR}-12-30` })).status).toBe(200);
    expect((await change({ endsOn: `${YEAR}-12-31` })).status).toBe(200);
    await buy(teamId, 40_000);
    expect((await change({ endsOn: `${YEAR}-12-30` })).body.code).toBe('BUDGET_IN_USE');
    expect((await change({ amountMinor: 39_999 })).body.code).toBe('BUDGET_IN_USE');
    const { body } = await change({ amountMinor: 40_000, name: 'Reduced' });
    expect(body).toMatchObject({ name: 'Reduced', amountMinor: 40_000, availableMinor: 0 });
    expect((await as.planner.delete(`/budgets/${budgetId}`)).body.code).toBe('BUDGET_IN_USE');
    const { body: audit } = await as.admin.get(`/audit-events?entityId=${budgetId}`);
    expect(audit.items[0]).toMatchObject({
      action: 'budget.updated',
      data: { from: { amountMinor: 100_000 }, to: { amountMinor: 40_000 } },
    });
    const empty = await setUp(1);
    expect((await as.planner.delete(`/budgets/${empty.budgetId}`)).status).toBe(204);
    expect((await as.planner.get(`/budgets/${empty.budgetId}`)).status).toBe(404);
  });
});

describe('who sees and changes what', () => {
  test('members see totals, managers and finance the details, another company nothing', async () => {
    const { teamId, budgetId } = await setUp(100_000);
    const outsider = await signIn(server, (await company.addPerson('MANAGER')).email);
    const routes = ['', '/entries', '/breakdown', '/commitments'];
    const read = (client: Client) =>
      Promise.all(routes.map((route) => client.get(`/budgets/${budgetId}${route}`))).then(
        (replies) => replies.map(({ status }) => status),
      );
    const everything = [200, 200, 200, 200];
    for (const client of [as.manager, as.finance, as.planner, as.admin]) {
      expect(await read(client)).toEqual(everything);
    }
    expect(await read(as.employee)).toEqual([200, 403, 403, 403]);
    const nothing = [404, 404, 404, 404];
    expect([await read(outsider), await read(as.stranger)]).toEqual([nothing, nothing]);
    expect((await as.employee.get(`/budgets/${budgetId}`)).body.canSeeDetails).toBe(false);

    for (const client of [as.employee, as.manager, as.finance]) {
      expect((await client.patch(`/budgets/${budgetId}`, { amountMinor: 1 })).status).toBe(403);
      expect((await client.delete(`/budgets/${budgetId}`)).status).toBe(403);
      expect((await client.post('/budgets', {})).status).toBe(403);
    }
    expect((await as.stranger.patch(`/budgets/${budgetId}`, { name: 'Mine' })).status).toBe(404);
    expect((await as.stranger.delete(`/budgets/${budgetId}`)).status).toBe(404);
    const foreign = await as.stranger.post('/budgets', {
      teamId,
      name: 'Mine',
      startsOn: '2040-01-01',
      endsOn: '2040-12-31',
      amountMinor: 1,
    });
    expect(foreign.body.errors).toEqual([{ path: 'teamId', code: 'notAvailable' }]);
  });

  test('the overview adds up the company, only for finance and planners', async () => {
    const { body } = await as.finance.get('/budgets/overview');
    const { body: list } = await as.finance.get(`/budgets?pageSize=100&on=${TODAY}`);
    const sum = (key: string) =>
      list.items.reduce((total: number, item: Record<string, number>) => total + item[key]!, 0);
    expect(body).toMatchObject({
      on: TODAY,
      budgets: list.total,
      amountMinor: sum('amountMinor'),
      committedMinor: sum('committedMinor'),
      consumedMinor: sum('consumedMinor'),
      availableMinor: sum('availableMinor'),
    });
    expect((await as.stranger.get('/budgets/overview')).body.budgets).toBe(0);
    expect((await as.manager.get('/budgets/overview')).status).toBe(403);
    expect((await as.finance.get('/budgets/overview?on=2001-01-01')).body.amountMinor).toBe(0);
  });

  test('details show consumption by month and category, and open purchases', async () => {
    const { teamId, budgetId } = await setUp(1_000_000);
    const january = { spendDate: `${YEAR}-01-15` };
    const december = { spendDate: TODAY, categoryId: travel };
    await approve(as.manager, await sendExpense(teamId, 1_000, undefined, january));
    await approve(as.manager, await sendExpense(teamId, 2_000, undefined, january));
    await approve(as.manager, await sendExpense(teamId, 5_000, undefined, december));
    const { body } = await as.manager.get(`/budgets/${budgetId}/breakdown`);
    const byMonth = new Map<string, number>();
    byMonth.set(`${YEAR}-01`, 3_000);
    byMonth.set(TODAY.slice(0, 7), (byMonth.get(TODAY.slice(0, 7)) ?? 0) + 5_000);
    expect(body).toEqual({
      byMonth: [...byMonth].map(([month, consumedMinor]) => ({ month, consumedMinor })),
      byCategory: [
        { category: { id: travel, name: 'Travel' }, consumedMinor: 5_000 },
        { category: { id: category, name: 'Hardware' }, consumedMinor: 3_000 },
      ],
    });

    const [open, spent] = [await buy(teamId, 40_000), await buy(teamId, 30_000)];
    await approve(as.manager, await sendExpense(teamId, 10_000, open.id));
    await approve(as.manager, await sendExpense(teamId, 30_000, spent.id));
    const { body: commitments } = await as.manager.get(`/budgets/${budgetId}/commitments`);
    expect(commitments).toMatchObject({
      total: 1,
      items: [{ id: open.id, amountMinor: 40_000, committedMinor: 30_000 }],
    });
  });
});
