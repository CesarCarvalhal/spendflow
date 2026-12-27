import { randomUUID } from 'node:crypto';
import {
  type Client,
  createCompany,
  type Member,
  signIn,
  startApp,
  type TestApp,
} from './support.js';

let server: TestApp;
let admin: Client;
let stranger: Client;
let employee: Client;
let manager: Client;
let people: { employee: Member; manager: Member; finance: Member };
let teamId: string;

const TODAY = new Date().toISOString().slice(0, 10);
const name = () => `Name ${randomUUID().slice(0, 8)}`;

beforeAll(async () => {
  server = await startApp();
  const [own, other] = await Promise.all([createCompany(server), createCompany(server)]);
  people = {
    employee: await own.addPerson('EMPLOYEE'),
    manager: await own.addPerson('MANAGER'),
    finance: await own.addPerson('EMPLOYEE', { granted: ['finance.review', 'budgets.manage'] }),
  };
  teamId = await own.addTeam({ [people.employee.id]: false, [people.manager.id]: true });
  [admin, stranger, employee, manager] = (await Promise.all(
    [own.admin, other.admin, people.employee, people.manager].map(({ email }) =>
      signIn(server, email),
    ),
  )) as [Client, Client, Client, Client];
});
afterAll(() => server.app.close());

const text = (key: string, changes: object = {}) => ({
  key,
  type: 'TEXT',
  label: `Field ${key}`,
  description: null,
  required: false,
  defaultValue: null,
  options: null,
  validation: null,
  visibleWhen: null,
  ...changes,
});

const ok = async (reply: Promise<{ status: number; body: any }>, status = 200) => {
  const { status: actual, body } = await reply;
  expect([actual, body?.code, body?.errors]).toEqual([status, undefined, undefined]);
  return body;
};

const addCategory = async () =>
  (await ok(admin.post('/categories', { name: name() }), 201)).id as string;
const addForm = (changes: object = {}) =>
  ok(admin.post('/forms', { name: name(), requestType: 'PURCHASE', ...changes }), 201);
const publish = (client: Client, id: string, baseVersion: number, fields: unknown) =>
  client.post(`/forms/${id}/versions`, { baseVersion, fields });
const resolve = async (categoryId: string) =>
  ok(employee.get(`/forms/resolve?type=PURCHASE&categoryId=${categoryId}`));

const draft = (categoryId: string, changes: object = {}) =>
  ok(
    employee.post('/requests', {
      type: 'PURCHASE',
      title: 'Monitor',
      teamId,
      categoryId,
      amountMinor: 5_000,
      supplier: 'Shop',
      spendDate: TODAY,
      ...changes,
    }),
    201,
  );
const submit = ({ id, version }: { id: string; version: number }) =>
  employee.post(`/requests/${id}/submit`, { version });

/** An active form for a category of its own, with one published field. */
async function setUpForm(fields: unknown[] = [text('f_a')]) {
  const categoryId = await addCategory();
  const { id } = await addForm();
  await ok(publish(admin, id, 1, fields), 201);
  await ok(admin.patch(`/forms/${id}`, { isActive: true, categoryIds: [categoryId] }));
  return { id: id as string, categoryId };
}

test('only an admin changes the configuration, and never the one of another company', async () => {
  const { id } = await addForm();
  const rule = await ok(admin.post('/approval-rules', ruleWith()), 201);
  const routes: [string, string, unknown][] = [
    ['POST', '/forms', { name: name(), requestType: 'EXPENSE' }],
    ['PATCH', `/forms/${id}`, { name: name() }],
    ['POST', `/forms/${id}/versions`, { baseVersion: 1, fields: [] }],
    ['POST', '/approval-rules', ruleWith()],
    ['PUT', '/approval-rules/order', { ids: [] }],
    ['PUT', `/approval-rules/${rule.id}`, ruleWith()],
    ['DELETE', `/approval-rules/${rule.id}`, undefined],
  ];
  const finance = await signIn(server, people.finance.email);
  for (const [method, path, body] of routes) {
    for (const client of [employee, manager, finance]) {
      expect([path, (await client.send(method, path, body)).status]).toEqual([path, 403]);
    }
    if (path.includes(id) || path.includes(rule.id)) {
      expect([path, (await stranger.send(method, path, body)).status]).toEqual([path, 404]);
    }
  }
  const copy = await stranger.post('/forms', {
    name: name(),
    requestType: 'PURCHASE',
    copyFromId: id,
  });
  expect(copy.body.errors).toEqual([{ path: 'copyFromId', code: 'notAvailable' }]);
  // Nothing of the above changed anything.
  expect((await admin.get(`/forms/${id}/versions`)).body.total).toBe(1);
  await ok(admin.delete(`/approval-rules/${rule.id}`), 204);
});

describe('forms', () => {
  test('a new one is empty and inactive; a copy takes the fields', async () => {
    const created = await addForm();
    expect(created).toMatchObject({ isActive: false, isDefault: false, version: 1, fieldCount: 0 });
    await ok(publish(admin, created.id, 1, [text('f_a'), text('f_b')]), 201);
    const copy = await addForm({ requestType: 'EXPENSE', copyFromId: created.id });
    expect(copy).toMatchObject({
      requestType: 'EXPENSE',
      isActive: false,
      version: 1,
      fieldCount: 2,
      categories: [],
    });
    const repeated = await admin.post('/forms', { name: copy.name, requestType: 'PURCHASE' });
    expect(repeated.body.code).toBe('DUPLICATE_VALUE');
  });

  test('publishing keeps every version, and requests keep theirs', async () => {
    const { id, categoryId } = await setUpForm();
    const sent = await ok(submit(await draft(categoryId, { customValues: { f_a: 'Old' } })));
    const pending = await draft(categoryId, { customValues: { f_a: 'Kept' } });

    const next = [text('f_b', { required: true }), text('f_a', { label: 'Renamed' })];
    const published = await ok(publish(admin, id, 2, next), 201);
    expect(published).toMatchObject({ version: 3, isCurrent: true, fields: next });
    expect((await resolve(categoryId)).id).toBe(published.id);

    const { body: old } = await employee.get(`/requests/${sent.id}`);
    expect(old.formVersion).toMatchObject({ version: 2, fields: [text('f_a')] });
    expect(old.customValues).toEqual({ f_a: 'Old' });

    expect((await submit(pending)).body.code).toBe('FORM_OUTDATED');
    const saved = await ok(
      employee.patch(`/requests/${pending.id}`, { version: pending.version, title: 'Again' }),
    );
    expect([saved.formVersion.version, saved.customValues]).toEqual([3, { f_a: 'Kept' }]);
    expect((await submit(saved)).body.errors).toEqual([
      { path: 'customValues.f_b', code: 'required' },
    ]);

    const { body: versions } = await admin.get(`/forms/${id}/versions`);
    expect(
      versions.items.map(({ version, isCurrent }: Record<string, unknown>) => [version, isCurrent]),
    ).toEqual([
      [3, true],
      [2, false],
      [1, false],
    ]);
  });

  test('rejects a definition that does not work', async () => {
    const { id } = await addForm();
    const { status, body } = await publish(admin, id, 1, [
      text('f_a', { label: '' }),
      text('f_a', { visibleWhen: { field: 'f_z', operator: 'EQUALS', value: 'x' } }),
    ]);
    expect([status, body.code]).toEqual([400, 'VALIDATION_ERROR']);
    expect(body.errors).toEqual([{ path: 'fields.0.label', code: 'required' }]);
    const condition = await publish(admin, id, 1, [
      text('f_a', { visibleWhen: { field: 'f_z', operator: 'EQUALS', value: 'x' } }),
    ]);
    expect(condition.body.errors).toEqual([
      { path: 'fields.0.visibleWhen.field', code: 'notEarlier' },
    ]);
    for (const fields of [null, 'x', { 0: text('f_a') }, [null]]) {
      expect((await publish(admin, id, 1, fields)).status).toBe(400);
    }
  });

  test('two people publishing at once: the second one has to look again', async () => {
    const { id } = await addForm();
    const replies = await Promise.all([
      publish(admin, id, 1, [text('f_a')]),
      publish(admin, id, 1, [text('f_b')]),
    ]);
    expect(replies.map(({ body }) => body.code ?? body.version).sort()).toEqual([
      2,
      'VERSION_CONFLICT',
    ]);
  });

  test('publishing the same again does not create a version', async () => {
    const { id } = await setUpForm();
    expect((await ok(publish(admin, id, 2, [text('f_a')]), 201)).version).toBe(2);
  });

  test('a category has one form per type, and goes back to the default one', async () => {
    const { id, categoryId } = await setUpForm();
    const other = await addForm();
    const assign = (formId: string, changes: object) => admin.patch(`/forms/${formId}`, changes);

    // Being inactive, it cannot take categories.
    expect((await ok(assign(other.id, { categoryIds: [categoryId] }))).categories).toEqual([]);
    expect((await resolve(categoryId)).formId).toBe(id);
    await ok(assign(other.id, { isActive: true, categoryIds: [categoryId] }));
    expect((await resolve(categoryId)).formId).toBe(other.id);
    expect((await ok(assign(id, { name: name() }))).categories).toEqual([]);

    expect((await ok(assign(other.id, { isActive: false }))).categories).toEqual([]);
    const { items } = await ok(admin.get('/forms?type=PURCHASE'));
    const byDefault = items.find(({ isDefault }: { isDefault: boolean }) => isDefault);
    expect((await resolve(categoryId)).formId).toBe(byDefault.id);

    expect((await assign(byDefault.id, { isActive: false })).body.code).toBe('DEFAULT_REQUIRED');
    expect((await assign(byDefault.id, { categoryIds: [categoryId] })).body.errors).toEqual([
      { path: 'categoryIds', code: 'notAllowed' },
    ]);
    const { body: foreign } = await stranger.post('/categories', { name: name() });
    const taken = await assign(id, { categoryIds: [foreign.id] });
    expect(taken.body.errors).toEqual([{ path: 'categoryIds', code: 'notAvailable' }]);
  });
});

function ruleWith(changes: object = {}) {
  return { name: name(), isActive: true, steps: [{ type: 'FINANCE' }], ...changes };
}

describe('approval rules', () => {
  const list = async () => (await ok(admin.get('/approval-rules?pageSize=100'))).items;
  const stepsFor = async (categoryId: string, changes: object = {}) => {
    const sent = await ok(submit(await draft(categoryId, changes)));
    return sent.steps
      .filter(({ origin }: { origin: string }) => origin === 'RULE')
      .map(({ type }: { type: string }) => type);
  };

  test('the first one that matches applies, and sent requests do not change', async () => {
    const categoryId = await addCategory();
    const wide = await ok(admin.post('/approval-rules', ruleWith({ categoryId })), 201);
    const assigneeId = people.manager.id;
    const steps = [{ type: 'SPECIFIC_USER', assigneeId }, { type: 'FINANCE' }];
    const exact = await ok(
      admin.post(
        '/approval-rules',
        ruleWith({ categoryId, teamId, requestType: 'PURCHASE', aboveAmountMinor: 1_000, steps }),
      ),
      201,
    );
    expect(exact.steps).toEqual([
      { type: 'SPECIFIC_USER', assignee: { id: assigneeId, name: 'MANAGER' } },
      { type: 'FINANCE', assignee: null },
    ]);
    expect(await stepsFor(categoryId)).toEqual(['FINANCE']);

    const sent = await ok(submit(await draft(categoryId)));
    const ids = (await list()).slice(0, -1).map(({ id }: { id: string }) => id);
    const order = [exact.id, ...ids.filter((id: string) => id !== exact.id)];
    await ok(admin.put('/approval-rules/order', { ids: order }), 204);
    const after = await list();
    expect(after.map(({ id }: { id: string }) => id).slice(0, -1)).toEqual(order);
    expect(after.at(-1).isDefault).toBe(true);
    expect(await stepsFor(categoryId)).toEqual(['SPECIFIC_USER', 'FINANCE']);
    expect(await stepsFor(categoryId, { amountMinor: 1_000 })).toEqual(['FINANCE']);

    await ok(admin.put(`/approval-rules/${exact.id}`, ruleWith({ categoryId, isActive: false })));
    expect(await stepsFor(categoryId)).toEqual(['FINANCE']);
    await ok(admin.delete(`/approval-rules/${wide.id}`), 204);
    expect(await stepsFor(categoryId)).toEqual(['TEAM_MANAGER']);
    const { body } = await employee.get(`/requests/${sent.id}`);
    expect(body.steps).toEqual(sent.steps);
    await ok(admin.delete(`/approval-rules/${exact.id}`), 204);
  });

  test('checks that an active rule can work', async () => {
    const errorsOf = async (changes: object) =>
      (await admin.post('/approval-rules', ruleWith(changes))).body.errors;
    const person = (assigneeId?: string) => ({ type: 'SPECIFIC_USER', assigneeId });
    const missing = randomUUID();
    expect(await errorsOf({ teamId: missing, categoryId: missing })).toEqual([
      { path: 'teamId', code: 'notAvailable' },
      { path: 'categoryId', code: 'notAvailable' },
    ]);
    const { manager, employee } = people;
    expect(
      await errorsOf({
        steps: [
          person(),
          person(employee.id),
          person(manager.id),
          person(manager.id),
          { type: 'FINANCE', assigneeId: manager.id },
        ],
      }),
    ).toEqual([
      { path: 'steps.0.assigneeId', code: 'required' },
      { path: 'steps.1.assigneeId', code: 'notAvailable' },
      { path: 'steps.3.assigneeId', code: 'duplicate' },
      { path: 'steps.4.assigneeId', code: 'notAllowed' },
    ]);
    expect(await errorsOf({ steps: [{ type: 'FINANCE' }, { type: 'FINANCE' }] })).toEqual([
      { path: 'steps.1.type', code: 'duplicate' },
    ]);
    for (const changes of [
      { steps: [] },
      { steps: Array(6).fill({ type: 'SPECIFIC_USER' }) },
      { steps: [{ type: 'NOBODY' }] },
      { aboveAmountMinor: -1 },
      { name: ' ' },
    ]) {
      expect(await errorsOf(changes)).toHaveLength(1);
    }
  });

  test('a rule whose category is archived can only be switched off', async () => {
    const categoryId = await addCategory();
    const input = ruleWith({ categoryId });
    const { id } = await ok(admin.post('/approval-rules', input), 201);
    await ok(admin.post(`/categories/${categoryId}/archive`));
    const kept = await admin.put(`/approval-rules/${id}`, input);
    expect(kept.body.errors).toEqual([{ path: 'categoryId', code: 'notAvailable' }]);
    await ok(admin.put(`/approval-rules/${id}`, { ...input, isActive: false }));
    await ok(admin.delete(`/approval-rules/${id}`), 204);
  });

  test('the default one only changes its name and steps', async () => {
    const byDefault = (await list()).at(-1);
    const path = `/approval-rules/${byDefault.id}`;
    const steps = [{ type: 'TEAM_MANAGER' }];
    const denied = await admin.put(path, ruleWith({ steps, aboveAmountMinor: 0, teamId }));
    expect(denied.body.errors).toEqual([
      { path: 'teamId', code: 'notAllowed' },
      { path: 'aboveAmountMinor', code: 'notAllowed' },
    ]);
    const off = await admin.put(path, ruleWith({ steps, isActive: false }));
    expect(off.body.code).toBe('DEFAULT_REQUIRED');
    expect((await admin.delete(path)).body.code).toBe('DEFAULT_REQUIRED');
    const renamed = await ok(admin.put(path, ruleWith({ steps, name: 'Last resort' })));
    expect(renamed).toMatchObject({ name: 'Last resort', isDefault: true });
    const { body: audit } = await admin.get(`/audit-events?entityId=${byDefault.id}`);
    expect(audit.items[0]).toMatchObject({
      action: 'approval_rule.updated',
      entityType: 'approval_rule',
      data: { to: { name: 'Last resort' } },
    });
  });

  test('an order that misses or adds a rule is out of date', async () => {
    const [first, second] = [
      await ok(admin.post('/approval-rules', ruleWith()), 201),
      await ok(admin.post('/approval-rules', ruleWith()), 201),
    ];
    const byDefault = (await list()).at(-1).id;
    for (const ids of [[first.id], [first.id, second.id, byDefault], [first.id, randomUUID()]]) {
      const { body } = await admin.put('/approval-rules/order', { ids });
      expect(body.code).toBe('VERSION_CONFLICT');
    }
    for (const { id } of [first, second]) await ok(admin.delete(`/approval-rules/${id}`), 204);
  });

  test('sending while a rule is removed never leaves a request without steps', async () => {
    const categoryId = await addCategory();
    for (let attempt = 0; attempt < 5; attempt++) {
      const { id } = await ok(admin.post('/approval-rules', ruleWith({ categoryId })), 201);
      const ready = await draft(categoryId);
      const [sent] = await Promise.all([submit(ready), admin.delete(`/approval-rules/${id}`)]);
      expect(sent.status).toBe(200);
      expect(sent.body.currentStep).not.toBeNull();
    }
  });
});
