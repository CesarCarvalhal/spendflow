import { Suspense } from 'react';
import { createBrowserRouter, Outlet } from 'react-router';
import { ErrorState, StartingUp } from '@/components/shared/states';
import { InvitePage } from '@/features/auth/invite-page';
import { OverviewPage } from '@/features/overview/overview-page';
import { PendingPage } from '@/features/requests/pending-page';
import { RequestPage } from '@/features/requests/request-page';
import { RequestsPage } from '@/features/requests/requests-page';
import { EntryPage } from './entry-page';
import { NotFoundPage, RequireAnyPermission } from './guards';
import { AppLayout } from './layout/app-layout';

const requestForms = () => import('@/features/requests/request-form-page');
const approvalRules = () => import('@/features/settings/approval-rule-page');

const errorElement = <ErrorState onRetry={() => window.location.reload()} />;

export const router = createBrowserRouter([
  {
    element: (
      <Suspense fallback={<StartingUp />}>
        <Outlet />
      </Suspense>
    ),
    errorElement,
    children: [
      { path: 'login', element: <EntryPage /> },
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
      {
        path: 'budgets',
        lazy: async () => ({
          Component: (await import('@/features/budgets/budgets-page')).BudgetsPage,
        }),
      },
      {
        path: 'budgets/:id',
        lazy: async () => ({
          Component: (await import('@/features/budgets/budget-page')).BudgetPage,
        }),
      },
      {
        path: 'team',
        lazy: async () => ({ Component: (await import('@/features/team/team-page')).TeamPage }),
      },
      {
        path: 'team/:id',
        lazy: async () => ({
          Component: (await import('@/features/team/team-detail-page')).TeamDetailPage,
        }),
      },
      {
        path: 'settings',
        element: <RequireAnyPermission anyOf={['settings.manage']} />,
        children: [
          {
            lazy: async () => ({
              Component: (await import('@/features/settings/settings-layout')).SettingsLayout,
            }),
            children: [
              {
                index: true,
                lazy: async () => ({
                  Component: (await import('@/features/settings/general-section')).GeneralSection,
                }),
              },
              {
                path: 'users',
                lazy: async () => ({
                  Component: (await import('@/features/settings/users-section')).UsersSection,
                }),
              },
              {
                path: 'categories',
                lazy: async () => ({
                  Component: (await import('@/features/settings/categories-section'))
                    .CategoriesSection,
                }),
              },
              {
                path: 'forms',
                lazy: async () => ({
                  Component: (await import('@/features/settings/forms-section')).FormsSection,
                }),
              },
              {
                path: 'approval-rules',
                lazy: async () => ({
                  Component: (await import('@/features/settings/approval-rules-section'))
                    .ApprovalRulesSection,
                }),
              },
              {
                path: 'audit',
                lazy: async () => ({
                  Component: (await import('@/features/settings/audit-section')).AuditSection,
                }),
              },
            ],
          },
          {
            path: 'users/:id',
            lazy: async () => ({
              Component: (await import('@/features/settings/user-page')).UserPage,
            }),
          },
          {
            path: 'forms/:id',
            lazy: async () => ({
              Component: (await import('@/features/settings/form-editor-page')).FormEditorPage,
            }),
          },
          {
            path: 'approval-rules/new',
            lazy: async () => ({ Component: (await approvalRules()).NewApprovalRulePage }),
          },
          {
            path: 'approval-rules/:id',
            lazy: async () => ({ Component: (await approvalRules()).ApprovalRulePage }),
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
