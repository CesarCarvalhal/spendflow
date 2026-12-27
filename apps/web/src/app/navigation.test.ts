import { effectivePermissions } from '@spendflow/shared';
import { expect, test } from 'vitest';
import { navigationFor } from './navigation';

const labels = (...args: Parameters<typeof effectivePermissions>) =>
  navigationFor([...effectivePermissions(...args)]).map(({ label }) => label);

test('only administrators see the settings', () => {
  expect(labels('ADMIN', [])).toContain('Configuración');
  expect(labels('MANAGER', [])).not.toContain('Configuración');
  expect(labels('EMPLOYEE', ['finance.review', 'budgets.manage'])).not.toContain('Configuración');
});

test('everyone reaches requests, budgets and their team', () => {
  expect(labels('EMPLOYEE', [])).toEqual([
    'Overview',
    'Solicitudes',
    'Compras',
    'Gastos',
    'Presupuestos',
    'Equipo',
  ]);
});
