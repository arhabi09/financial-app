import { Navigate, type RouteObject } from 'react-router'
import { RequireAuth } from '@/auth/AuthProvider'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { BudgetDetailPage, BudgetsPage } from '@/features/budgets/BudgetsPage'
import { CategoriesPage, WalletsPage } from '@/features/manage/ManagePages'
import { GoalPage } from '@/features/goals/GoalsPage'
import { FamilyPage } from '@/features/family/FamilyPage'
import { ImportTransactionsPage } from '@/features/import/ImportTransactionsPage'
import { ReconcileWalletPage } from '@/features/manage/ReconcileWalletPage'
import { MorePage } from '@/features/more/MorePage'
import { RecurringFormPage, RecurringListPage } from '@/features/recurring/RecurringPages'
import { SummaryDetailPage } from '@/features/summary/SummaryDetailPage'
import { SummaryPage } from '@/features/summary/SummaryPage'
import { AddTransactionPage } from '@/features/transactions/AddTransactionPage'
import { TransactionsPage } from '@/features/transactions/TransactionsPage'
import { AppLayout } from './AppLayout'
import { HomeRedirect, LegacyWalletRedirect } from './RouteRedirects'

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <HomeRedirect /> },
          { path: 'summary', element: <SummaryPage /> },
          { path: 'summary/:metric', element: <SummaryDetailPage />, handle: { hideMobileNav: true } },
          { path: 'transactions', element: <TransactionsPage /> },
          { path: 'transactions/new', element: <AddTransactionPage />, handle: { hideMobileNav: true } },
          { path: 'transactions/:id/edit', element: <AddTransactionPage />, handle: { hideMobileNav: true } },
          { path: 'budgets', element: <BudgetsPage /> },
          { path: 'budgets/new', element: <BudgetsPage />, handle: { hideMobileNav: true } },
          { path: 'budgets/:id', element: <BudgetDetailPage />, handle: { hideMobileNav: true } },
          { path: 'budgets/:id/edit', element: <BudgetDetailPage />, handle: { hideMobileNav: true } },
          { path: 'goals/new', element: <GoalPage key="new" mode="new" />, handle: { hideMobileNav: true } },
          { path: 'goals/:id/edit', element: <GoalPage key="edit" mode="edit" />, handle: { hideMobileNav: true } },
          { path: 'goals/:id', element: <GoalPage key="detail" mode="detail" />, handle: { hideMobileNav: true } },
          { path: 'more', element: <MorePage /> },
          { path: 'family', element: <FamilyPage />, handle: { hideMobileNav: true } },
          { path: 'family/:id', element: <FamilyPage />, handle: { hideMobileNav: true } },
          { path: 'more/import', element: <ImportTransactionsPage />, handle: { hideMobileNav: true } },
          { path: 'more/wallets/*', element: <LegacyWalletRedirect /> },
          { path: 'wallets', element: <WalletsPage /> },
          { path: 'wallets/new', element: <WalletsPage />, handle: { hideMobileNav: true } },
          { path: 'wallets/:id/edit', element: <WalletsPage />, handle: { hideMobileNav: true } },
          { path: 'wallets/:id/reconcile', element: <ReconcileWalletPage />, handle: { hideMobileNav: true } },
          { path: 'more/categories', element: <CategoriesPage />, handle: { hideMobileNav: true } },
          { path: 'more/categories/new', element: <CategoriesPage />, handle: { hideMobileNav: true } },
          { path: 'more/categories/:id/edit', element: <CategoriesPage />, handle: { hideMobileNav: true } },
          { path: 'more/recurring', element: <RecurringListPage />, handle: { hideMobileNav: true } },
          { path: 'more/recurring/new', element: <RecurringFormPage />, handle: { hideMobileNav: true } },
          { path: 'more/recurring/:id', element: <RecurringFormPage />, handle: { hideMobileNav: true } },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]
