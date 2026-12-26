import { beforeEach, expect, test } from 'vitest';
import { mockServer } from './server';

beforeEach(() => mockServer.reset());
const as = (userId: string) => mockServer.switchDemoUser(userId);

test('the sample purchase goes from Ana to approved, step by step', () => {
  const before = mockServer.listBudgets()[0];
  as('ana');
  expect(mockServer.getRequest('request-128').allowedActions).not.toContain('approve');
  for (const userId of ['carlos', 'marta', 'laura']) {
    as(userId);
    expect(mockServer.listPendingApprovals().map(({ id }) => id)).toContain('request-128');
    mockServer.decideRequest('request-128', 'APPROVE', null);
  }
  as('ana');
  expect(mockServer.getRequest('request-128').status).toBe('APPROVED');
  expect(mockServer.listBudgets()[0]?.committedMinor).toBe((before?.committedMinor ?? 0) + 140_000);
});

test('each person only sees what belongs to them', () => {
  as('ana');
  const own = mockServer.listRequests({ pageSize: 100 }).items;
  expect(new Set(own.map(({ requester }) => requester.id))).toEqual(new Set(['ana']));
  expect(() => mockServer.getRequest('request-126')).toThrow();
  expect(() => mockServer.listUsers()).toThrow();

  as('carlos');
  const teams = mockServer.listRequests({ pageSize: 100 }).items.map(({ team }) => team.id);
  expect(new Set(teams)).toEqual(new Set(['engineering', 'marketing']));
});

test('role and data change with the company', () => {
  as('laura');
  expect(mockServer.getSession().role).toBe('ADMIN');
  mockServer.switchOrganization('nebula');
  expect(mockServer.getSession().role).toBe('EMPLOYEE');
  expect(mockServer.listRequests({}).total).toBe(0);
});
