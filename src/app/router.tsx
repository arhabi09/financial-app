import { Navigate, type RouteObject } from 'react-router'
import { RequireAuth } from '@/auth/AuthProvider'
import { LoginPage } from '@/features/auth/LoginPage'
import { BudgetsPage } from '@/features/budgets/BudgetsPage'
import { MorePage } from '@/features/more/MorePage'
import { SummaryPage } from '@/features/summary/SummaryPage'
import { AddTransactionPage } from '@/features/transactions/AddTransactionPage'
import { TransactionsPage } from '@/features/transactions/TransactionsPage'
import { AppLayout } from './AppLayout'

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <SummaryPage /> },
          { path: 'transactions', element: <TransactionsPage /> },
          { path: 'transactions/new', element: <AddTransactionPage /> },
          { path: 'budgets', element: <BudgetsPage /> },
          { path: 'more', element: <MorePage /> },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]
