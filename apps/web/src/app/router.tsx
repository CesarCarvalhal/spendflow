import { Suspense } from 'react';
import { createBrowserRouter, Outlet } from 'react-router';
import { ErrorState } from '@/components/shared/states';
import { InvitePage } from '@/features/auth/invite-page';
import { LoginPage } from '@/features/auth/login-page';
import { BudgetPage } from '@/features/budgets/budget-page';
import { BudgetsPage } from '@/features/budgets/budgets-page';
import { OverviewPage } from '@/features/overview/overview-page';
import { PendingPage } from '@/features/requests/pending-page';
import { RequestPage } from '@/features/requests/request-page';
import { RequestsPage } from '@/features/requests/requests-page';
import { TeamDetailPage } from '@/features/team/team-detail-page';
import { TeamPage } from '@/features/team/team-page';
import { NotFoundPage, RequireAnyPermission } from './guards';
import { AppLayout } from './layout/app-layout';

const requestForms = () => import('@/features/requests/request-form-page');
const settings = () => import('@/features/settings/settings-sections');

const errorElement = <ErrorState onRetry={() => window.location.reload()} />;

export const router = createBrowserRouter([
  {
    element: (
      <Suspense>
        <Outlet />
      </Suspense>
    ),
    errorElement,
    children: [
      { path: 'login', element: <LoginPage /> },
      { path: 'invite', element: <InvitePage /> },
    ],
  },
  {
    element: <AppLayout />,
    errorElement,
    hydrateFallbackElement: <></>,
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'requests', element: <RequestsPage /> },
      {
        path: 'requests/pending',
        element: <RequireAnyPermission anyOf={['requests.decide', 'finance.review']} />,
        children: [{ index: true, element: <PendingPage /> }],
      },
      { path: 'requests/:id', element: <RequestPage /> },
      {
        path: 'requests/:id/edit',
        lazy: async () => ({ Component: (await requestForms()).EditRequestPage }),
      },
      { path: 'purchases', element: <RequestsPage key="purchases" type="PURCHASE" /> },
      {
        path: 'purchases/new',
        lazy: async () => {
          const { NewRequestPage } = await requestForms();
          return { element: <NewRequestPage type="PURCHASE" /> };
        },
      },
      { path: 'expenses', element: <RequestsPage key="expenses" type="EXPENSE" /> },
      {
        path: 'expenses/new',
        lazy: async () => {
          const { NewRequestPage } = await requestForms();
          return { element: <NewRequestPage type="EXPENSE" /> };
        },
      },
      { path: 'budgets', element: <BudgetsPage /> },
      { path: 'budgets/:id', element: <BudgetPage /> },
      { path: 'team', element: <TeamPage /> },
      { path: 'team/:id', element: <TeamDetailPage /> },
      {
        path: 'settings',
        element: <RequireAnyPermission anyOf={['settings.manage']} />,
        children: [
          {
            lazy: async () => ({
              Component: (await import('@/features/settings/settings-layout')).SettingsLayout,
            }),
            children: [
              { index: true, lazy: async () => ({ Component: (await settings()).GeneralSection }) },
              { path: 'users', lazy: async () => ({ Component: (await settings()).UsersSection }) },
              {
                path: 'categories',
                lazy: async () => ({ Component: (await settings()).CategoriesSection }),
              },
              { path: 'forms', lazy: async () => ({ Component: (await settings()).FormsSection }) },
              {
                path: 'approval-rules',
                lazy: async () => ({ Component: (await settings()).ApprovalRulesSection }),
              },
              { path: 'audit', lazy: async () => ({ Component: (await settings()).AuditSection }) },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
