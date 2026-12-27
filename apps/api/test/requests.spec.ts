import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FormField } from '@spendflow/shared';
import {
  type Client,
  type Company,
  createCompany,
  type Member,
  signIn,
  startApp,
  type TestApp,
} from './support.js';

let server: TestApp;
let uploads: string;
let a: Company;
let b: Company;
let employee: Member;
let manager: Member;
let finance: Member;
let as: Record<'admin' | 'employee' | 'manager' | 'finance' | 'stranger', Client>;
let team: string;
let category: string;
let travel: string;

const TODAY = new Date().toISOString().slice(0, 10);
const field = (key: string, extra: Partial<FormField>): FormField => ({
  key,
  type: 'TEXT',
  label: key,
  description: null,
  required: false,
  defaultValue: null,
  options: null,
  validation: null,
  visibleWhen: null,
  ...extra,
});
const TRAVEL_FIELDS = [
  field('hotel', { type: 'BOOLEAN' }),
  field('nights', {
    type: 'NUMBER',
    required: true,
    visibleWhen: { field: 'hotel', operator: 'EQUALS', value: true },
  }),
  field('invoice', {
    type: 'FILE',
    required: true,
    validation: { max: 1 },
    visibleWhen: { field: 'hotel', operator: 'EQUALS', value: true },
  }),
];

beforeAll(async () => {
  uploads = await mkdtemp(join(tmpdir(), 'spendflow-'));
  process.env.UPLOADS_DIR = uploads;
  server = await startApp();
  [a, b] = await Promise.all([createCompany(server), createCompany(server)]);
  employee = await a.addPerson('EMPLOYEE');
  manager = await a.addPerson('MANAGER');
  finance = await a.addPerson('EMPLOYEE', { granted: ['finance.review'] });
  team = await a.addTeam({ [employee.id]: false, [manager.id]: true });
  const [admin, employee_, manager_, finance_, stranger] = await Promise.all(
    [a.admin, employee, manager, finance, b.admin].map(({ email }) => signIn(server, email)),
  );
  as = { admin, employee: employee_, manager: manager_, finance: finance_, stranger } as typeof as;
  category = (await as.admin.post('/categories', { name: 'Hardware' })).body.id;
  travel = (await as.admin.post('/categories', { name: 'Travel' })).body.id;

  const { tenantId } = a;
  await server.db.run(tenantId, async (tx) => {
    const form = await tx.form.create({ data: { tenantId, requestType: 'EXPENSE', name: 'Trip' } });
    await tx.formCategory.create({
      data: { tenantId, requestType: 'EXPENSE', categoryId: travel, formId: form.id },
    });
  });
  await publish(TRAVEL_FIELDS);
  await server.db.run(tenantId, (tx) =>
    tx.approvalRule.create({
      data: {
        tenantId,
        name: 'Over 1000',
        priority: 50,
        aboveAmountMinor: 100_000n,
        steps: {
          create: [
            { position: 1, type: 'FINANCE' },
            { position: 2, type: 'SPECIFIC_USER', userId: a.admin.id },
          ],
        },
      },
    }),
  );
});
afterAll(async () => {
  await server.app.close();
  await rm(uploads, { recursive: true, force: true });
});

/** Publishes a version of the travel form. */
async function publish(fields: FormField[]): Promise<void> {
  const { tenantId, admin } = a;
  await server.db.run(tenantId, async (tx) => {
    const form = await tx.form.findFirstOrThrow({
      where: { name: 'Trip' },
      include: { versions: true },
    });
    await tx.formVersion.updateMany({ where: { formId: form.id }, data: { isCurrent: false } });
    await tx.formVersion.create({
      data: {
        tenantId,
        formId: form.id,
        version: form.versions.length + 1,
        fields: fields.map((item) => ({ ...item })),
        isCurrent: true,
        publishedById: admin.id,
      },
    });
  });
}

const complete = (extra: object = {}) => ({
  type: 'PURCHASE',
  title: 'Monitor',
  teamId: team,
  categoryId: category,
  amountMinor: 20_000,
  supplier: 'Shop',
  spendDate: TODAY,
  ...extra,
});
const PDF = '%PDF-1.7 test';

async function create(extra: object = {}, client = as.employee) {
  const { status, body } = await client.post('/requests', complete(extra));
  expect([status, body.errors]).toEqual([201, undefined]);
  return body;
}
const submit = (request: { id: string; version: number }, client = as.employee) =>
  client.post(`/requests/${request.id}/submit`, { version: request.version });

function upload(
  client: Client,
  id: string,
  { name = 'invoice.pdf', content = PDF, fieldKey }: Partial<Record<string, string>> = {},
) {
  const form = new FormData();
  if (fieldKey) form.set('fieldKey', fieldKey);
  form.set('file', new Blob([content]), name);
  return client.upload(`/requests/${id}/attachments`, form);
}

const setStatus = (id: string, status: 'APPROVED' | 'RETURNED') =>
  server.db.run(a.tenantId, async (tx) => {
    await tx.approvalStep.updateMany({ where: { requestId: id }, data: { status: 'SKIPPED' } });
    await tx.request.update({ where: { id }, data: { status } });
  });

describe('drafts', () => {
  test('need only the basics and take the next number', async () => {
    const first = await create();
    const { status, body } = await as.employee.post('/requests', {
      type: 'EXPENSE',
      title: ' Taxi ',
      teamId: team,
      categoryId: category,
    });
    expect(status).toBe(201);
    expect(body).toMatchObject({
      number: first.number + 1,
      status: 'DRAFT',
      title: 'Taxi',
      amountMinor: null,
      version: 1,
      round: 0,
      steps: [],
      allowedActions: ['edit', 'submit', 'cancel'],
    });
  });

  test('simultaneous drafts never share a number', async () => {
    const drafts = await Promise.all(Array.from({ length: 8 }, () => create()));
    expect(new Set(drafts.map(({ number }) => number)).size).toBe(8);
  });

  test('change only what is sent, and `null` empties a field', async () => {
    const draft = await create({ description: 'Two\nlines' });
    const url = `/requests/${draft.id}`;
    const { body } = await as.employee.patch(url, { version: 1, title: 'New', supplier: null });
    expect(body).toMatchObject({
      title: 'New',
      supplier: null,
      description: 'Two\nlines',
      amountMinor: 20_000,
      spendDate: TODAY,
      version: 2,
    });
    const stale = await as.employee.patch(url, { version: 1, title: 'Lost' });
    expect([stale.status, stale.body.code]).toEqual([409, 'VERSION_CONFLICT']);
  });

  test('reject what the person cannot use, without saying whether it exists', async () => {
    const otherTeam = await a.addTeam();
    const foreignTeam = await b.addTeam({ [b.admin.id]: false });
    const foreignCategory = (await as.stranger.post('/categories', { name: 'X' })).body.id;
    const purchaseOfManager = await create({}, as.manager);
    const cases: [object, string][] = [
      [{ teamId: otherTeam }, 'teamId'],
      [{ teamId: foreignTeam }, 'teamId'],
      [{ teamId: randomUUID() }, 'teamId'],
      [{ categoryId: foreignCategory }, 'categoryId'],
      [{ type: 'EXPENSE', purchaseId: purchaseOfManager.id }, 'purchaseId'],
      [{ purchaseId: (await create()).id }, 'purchaseId'],
    ];
    for (const [extra, path] of cases) {
      const { status, body } = await as.employee.post('/requests', complete(extra));
      expect([status, body.errors]).toEqual([400, [{ path, code: 'notAvailable' }]]);
    }
    for (const extra of [{ amountMinor: 0 }, { amountMinor: 1.5 }, { spendDate: '2026-02-30' }]) {
      expect((await as.employee.post('/requests', complete(extra))).status).toBe(400);
    }
    // The server decides these.
    for (const extra of [{ status: 'APPROVED' }, { requesterId: manager.id }, { number: 1 }]) {
      expect((await as.employee.post('/requests', complete(extra))).status).toBe(400);
    }
  });
});

describe('sending', () => {
  test('copies the steps of the rule, tells who decides and is audited', async () => {
    const draft = await create();
    const { status, body } = await submit(draft);
    expect(status).toBe(200);
    expect(body).toMatchObject({
      status: 'PENDING_APPROVAL',
      round: 1,
      allowedActions: ['cancel', 'comment'],
      // Nobody created a budget, so finance must have a say.
      budget: { id: null, status: 'MISSING' },
      steps: [
        { type: 'TEAM_MANAGER', status: 'ACTIVE', origin: 'RULE' },
        { type: 'FINANCE', status: 'WAITING', origin: 'BUDGET' },
      ],
    });
    const { body: inbox } = await as.manager.get('/notifications');
    expect(inbox.items[0]).toMatchObject({ type: 'APPROVAL_REQUESTED', requestId: draft.id });
    const others = await Promise.all(
      [as.employee, as.admin].map((client) => client.get('/notifications')),
    );
    expect(others.map(({ body }) => body.total)).toEqual([0, 0]);

    const { body: history } = await as.employee.get(`/requests/${draft.id}/history`);
    expect(history.items).toMatchObject([
      { action: 'request.submitted', fromStatus: 'DRAFT', toStatus: 'PENDING_APPROVAL' },
      { action: 'request.created', fromStatus: null, toStatus: 'DRAFT' },
    ]);
  });

  test('uses the rule for the amount, and looks at the budget of that day', async () => {
    const own = await a.addTeam({ [employee.id]: false });
    await server.db.run(a.tenantId, (tx) =>
      tx.budget.create({
        data: {
          tenantId: a.tenantId,
          teamId: own,
          name: 'Year',
          startsOn: new Date(TODAY),
          endsOn: new Date(TODAY),
          amountMinor: 30_000n,
        },
      }),
    );
    const typesFor = async (amountMinor: number) => {
      const { body } = await submit(await create({ teamId: own, amountMinor }));
      return [body.budget.status, ...body.steps.map((step: { type: string }) => step.type)];
    };
    expect(await typesFor(30_000)).toEqual(['SUFFICIENT', 'TEAM_MANAGER']);
    expect(await typesFor(30_001)).toEqual(['INSUFFICIENT', 'TEAM_MANAGER', 'FINANCE']);
    expect(await typesFor(100_001)).toEqual(['INSUFFICIENT', 'FINANCE', 'SPECIFIC_USER']);
  });

  test('needs amount, supplier and date, and an expense cannot be in the future', async () => {
    const empty = await create({ amountMinor: null, supplier: null, spendDate: null });
    const { status, body } = await submit(empty);
    expect([status, body.errors.map(({ path }: { path: string }) => path)]).toEqual([
      400,
      ['amountMinor', 'supplier', 'spendDate'],
    ]);
    const future = await create({ type: 'EXPENSE', spendDate: '2999-01-01' });
    expect((await submit(future)).body.errors).toEqual([{ path: 'spendDate', code: 'future' }]);
  });

  test('two clicks at the same time send it once', async () => {
    const draft = await create();
    const replies = await Promise.all([submit(draft), submit(draft)]);
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
    const { body } = await as.employee.get(`/requests/${draft.id}`);
    expect(body.steps).toHaveLength(2);
  });

  test('a returned one starts another round', async () => {
    const { body: sent } = await submit(await create());
    await setStatus(sent.id, 'RETURNED');
    const { body: edited } = await as.employee.patch(`/requests/${sent.id}`, {
      version: sent.version,
      amountMinor: 200_000,
    });
    const { body } = await submit(edited);
    expect(body).toMatchObject({ round: 2, status: 'PENDING_APPROVAL' });
    expect(body.steps.map(({ round }: { round: number }) => round)).toEqual([1, 1, 2, 2]);
    expect(body.currentStep.type).toBe('FINANCE');
  });

  test('somebody who left the team cannot send', async () => {
    const own = await a.addTeam({ [employee.id]: false });
    const draft = await create({ teamId: own });
    await as.admin.delete(`/teams/${own}/members/${employee.id}`);
    expect((await submit(draft)).body.errors).toEqual([{ path: 'teamId', code: 'notAvailable' }]);
  });

  test('an expense needs its purchase approved', async () => {
    const purchase = await create();
    const link = { type: 'EXPENSE', purchaseId: purchase.id };
    const reply = await submit(await create(link));
    expect([reply.status, reply.body.code]).toEqual([409, 'PURCHASE_NOT_AVAILABLE']);
    await setStatus(purchase.id, 'APPROVED');
    const { status, body } = await submit(await create(link));
    expect([status, body.purchase.id]).toEqual([200, purchase.id]);
  });
});

describe('custom fields', () => {
  const trip = (customValues: object) =>
    complete({ type: 'EXPENSE', categoryId: travel, customValues });

  test('are checked by the server with the form of the category', async () => {
    const wrong = await as.employee.post('/requests', trip({ hotel: 'yes', other: 1 }));
    expect(wrong.body.errors).toEqual([
      { path: 'customValues.other', code: 'unknown' },
      { path: 'customValues.hotel', code: 'invalid' },
    ]);

    const { body: draft } = await as.employee.post('/requests', trip({ hotel: true }));
    expect((await submit(draft)).body.errors).toEqual([
      { path: 'customValues.nights', code: 'required' },
      { path: 'customValues.invoice', code: 'required' },
    ]);
    await as.employee.patch(`/requests/${draft.id}`, {
      version: 1,
      customValues: { hotel: true, nights: 2 },
    });
    expect((await upload(as.employee, draft.id, { fieldKey: 'invoice' })).status).toBe(201);
    const { status, body } = await submit({ id: draft.id, version: 2 });
    expect([status, body.customValues]).toEqual([200, { hotel: true, nights: 2 }]);
  });

  test('hidden answers are dropped', async () => {
    const { body } = await as.employee.post('/requests', trip({ hotel: false, nights: 3 }));
    expect(body.customValues).toEqual({ hotel: false });
  });

  test('another category keeps only the answers that fit', async () => {
    const { body: draft } = await as.employee.post('/requests', trip({ hotel: true, nights: 2 }));
    const { status, body } = await as.employee.patch(`/requests/${draft.id}`, {
      version: 1,
      categoryId: category,
    });
    expect([status, body.customValues]).toEqual([200, {}]);

    // The same when the person sends the answers of the form they still see.
    const { body: back } = await as.employee.patch(`/requests/${draft.id}`, {
      version: 2,
      categoryId: travel,
      customValues: { whatever: 1 },
    });
    expect(back.customValues).toEqual({});
  });

  test('a new version must be reviewed before sending', async () => {
    const { body: draft } = await as.employee.post('/requests', trip({}));
    await publish([...TRAVEL_FIELDS, field('city', { defaultValue: 'Madrid' })]);
    const outdated = await submit(draft);
    expect([outdated.status, outdated.body.code]).toEqual([409, 'FORM_OUTDATED']);
    const { body } = await as.employee.patch(`/requests/${draft.id}`, { version: 1 });
    expect([body.formVersion.version, body.customValues]).toEqual([2, { city: 'Madrid' }]);
    expect((await submit(body)).status).toBe(200);
  });
});

describe('cancelling', () => {
  test('stops the steps and is final', async () => {
    const { body: sent } = await submit(await create());
    const cancel = (version: number) =>
      as.employee.post(`/requests/${sent.id}/cancel`, { version });
    const { body } = await cancel(sent.version);
    expect(body).toMatchObject({
      status: 'CANCELLED',
      currentStep: null,
      allowedActions: ['comment'],
    });
    expect(body.steps.map(({ status }: { status: string }) => status)).toEqual([
      'SKIPPED',
      'SKIPPED',
    ]);
    const again = await cancel(body.version);
    expect([again.status, again.body.code]).toEqual([409, 'INVALID_TRANSITION']);
  });
});

describe('attachments', () => {
  test('go up, come down as a download and can be removed', async () => {
    const draft = await create();
    const name = `Señal 'ñ" (1).pdf`;
    const { status, body } = await upload(as.employee, draft.id, { name });
    expect(status).toBe(201);
    expect(body).toMatchObject({ mimeType: 'application/pdf', sizeBytes: PDF.length });
    const url = `/requests/${draft.id}/attachments/${body.id}`;

    const file = await as.employee.download(url);
    expect(await file.text()).toBe(PDF);
    expect(file.headers.get('x-content-type-options')).toBe('nosniff');
    expect(file.headers.get('content-security-policy')).toContain('sandbox');
    const disposition = file.headers.get('content-disposition') ?? '';
    expect(disposition).toMatch(/^attachment; filename\*=UTF-8''[\w%.-]+$/);
    expect(decodeURIComponent(disposition.split("''")[1] ?? '')).toBe(body.fileName);

    const files = async () => (await readdir(join(uploads, a.tenantId))).length;
    const before = await files();
    expect((await as.employee.delete(url)).status).toBe(204);
    expect(await files()).toBe(before - 1);
    expect((await as.employee.get(url)).status).toBe(404);
  });

  test('only what is allowed, whatever the name says', async () => {
    const { id } = await create();
    const code = async (options: Partial<Record<string, string>>) => {
      const { status, body } = await upload(as.employee, id, options);
      return [status, body.code];
    };
    const unsupported = [415, 'UNSUPPORTED_FILE_TYPE'];
    expect(await code({ content: '<script>alert(1)</script>' })).toEqual(unsupported);
    expect(await code({ name: 'invoice.exe' })).toEqual(unsupported);
    expect(await code({ content: PDF.padEnd(10 * 1024 * 1024 + 1) })).toEqual([
      413,
      'FILE_TOO_LARGE',
    ]);
    expect(await code({ fieldKey: 'invoice' })).toEqual([400, 'VALIDATION_ERROR']);
    const empty = await as.employee.upload(`/requests/${id}/attachments`, new FormData());
    expect(empty.body.errors).toEqual([{ path: 'file', code: 'required' }]);
  });

  test('ten per request, also when they arrive together', async () => {
    const { id } = await create();
    const replies = await Promise.all(Array.from({ length: 12 }, () => upload(as.employee, id)));
    expect(replies.filter(({ status }) => status === 201)).toHaveLength(10);
    const { body } = await as.employee.get(`/requests/${id}`);
    expect(body.attachments).toHaveLength(10);
  });

  test('a file that the server has lost is not found', async () => {
    const draft = await create();
    const { body } = await upload(as.employee, draft.id);
    await rm(join(uploads, a.tenantId), { recursive: true });
    const reply = await as.employee.get(`/requests/${draft.id}/attachments/${body.id}`);
    expect([reply.status, reply.body.code]).toEqual([404, 'NOT_FOUND']);
  });

  test('cannot change once the request is sent', async () => {
    const draft = await create();
    const { body: file } = await upload(as.employee, draft.id);
    await submit(draft);
    expect((await upload(as.employee, draft.id)).body.code).toBe('INVALID_TRANSITION');
    const removal = await as.employee.delete(`/requests/${draft.id}/attachments/${file.id}`);
    expect(removal.body.code).toBe('INVALID_TRANSITION');
  });
});

describe('who can do what', () => {
  test('others neither change a request nor see a draft; another company sees nothing', async () => {
    const draft = await create();
    const { body: file } = await upload(as.employee, draft.id);
    const { body: sent } = await submit(await create());
    const actions = (id: string): [string, string, unknown?][] => [
      ['PATCH', `/requests/${id}`, { version: 1, title: 'Hacked' }],
      ['POST', `/requests/${id}/submit`, { version: 1 }],
      ['POST', `/requests/${id}/cancel`, { version: 1 }],
      ['DELETE', `/requests/${id}/attachments/${file.id}`],
    ];
    const reads = (id: string): [string, string][] => [
      ['GET', `/requests/${id}`],
      ['GET', `/requests/${id}/history`],
      ['GET', `/requests/${id}/attachments/${file.id}`],
    ];
    const statuses = async (client: Client, id: string) => {
      const routes = [...actions(id), ...reads(id)];
      const replies = await Promise.all(routes.map((route) => client.send(...route)));
      return [...replies, await upload(client, id)].map(({ status }) => status);
    };
    const nothing = Array<number>(8).fill(404);
    expect(await statuses(as.manager, draft.id)).toEqual(nothing);
    expect(await statuses(as.finance, draft.id)).toEqual(nothing);
    expect(await statuses(as.stranger, draft.id)).toEqual(nothing);
    expect(await statuses(as.stranger, sent.id)).toEqual(nothing);

    // They see the sent one, but it is not theirs. The file belongs to the other request.
    const readOnly = [403, 403, 403, 403, 200, 200, 404, 403];
    expect(await statuses(as.manager, sent.id)).toEqual(readOnly);
    expect(await statuses(as.finance, sent.id)).toEqual(readOnly);
    expect(await statuses(as.admin, sent.id)).toEqual(readOnly);
    expect((await as.finance.get(`/requests/${sent.id}`)).body.allowedActions).toEqual(['comment']);
  });
});
