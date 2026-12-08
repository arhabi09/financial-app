import { Navigate, type RouteObject } from 'react-router'
import { RequireAuth } from '@/auth/AuthProvider'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { BudgetDetailPage, BudgetsPage } from '@/features/budgets/BudgetsPage'
import { CategoriesPage, WalletsPage } from '@/features/manage/ManagePages'
import { FamilyPage } from '@/features/family/FamilyPage'
import { ImportTransactionsPage } from '@/features/import/ImportTransactionsPage'
import { ReconcileWalletPage } from '@/features/manage/ReconcileWalletPage'
import { MorePage } from '@/features/more/MorePage'
import { SummaryPage } from '@/features/summary/SummaryPage'
import { AddTransactionPage } from '@/features/transactions/AddTransactionPage'
import { TransactionsPage } from '@/features/transactions/TransactionsPage'
import { AppLayout } from './AppLayout'

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <SummaryPage /> },
          { path: 'transactions', element: <TransactionsPage /> },
          { path: 'transactions/new', element: <AddTransactionPage /> },
          { path: 'transactions/:id/edit', element: <AddTransactionPage /> },
          { path: 'budgets', element: <BudgetsPage /> },
          { path: 'budgets/:id', element: <BudgetDetailPage /> },
          { path: 'more', element: <MorePage /> },
          { path: 'family', element: <FamilyPage /> },
          { path: 'family/:id', element: <FamilyPage /> },
          { path: 'more/import', element: <ImportTransactionsPage /> },
          { path: 'more/wallets', element: <WalletsPage /> },
          { path: 'more/wallets/:id/reconcile', element: <ReconcileWalletPage /> },
          { path: 'more/categories', element: <CategoriesPage /> },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]
