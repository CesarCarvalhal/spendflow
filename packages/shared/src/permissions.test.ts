import { expect, test } from 'vitest';
import { effectivePermissions, PERMISSIONS } from './permissions.js';

test('an employee can only create requests', () => {
  expect([...effectivePermissions('EMPLOYEE', [])]).toEqual(['requests.create']);
});

test('finance is granted to a person without changing their role', () => {
  const permissions = effectivePermissions('EMPLOYEE', ['finance.review']);
  expect(permissions.has('finance.review')).toBe(true);
  expect(permissions.has('requests.decide')).toBe(false);
});

test('an admin has every permission', () => {
  expect([...effectivePermissions('ADMIN', [])]).toEqual([...PERMISSIONS]);
});
