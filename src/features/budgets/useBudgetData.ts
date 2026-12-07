import { useEffect, useState } from 'react'
import { useStore } from '@/data/StoreProvider'
import type { Budget } from '@/data/types'
import { useTransactionData } from '@/features/transactions/useTransactionData'

export function useBudgetData() {
  const store = useStore()
  const transaction = useTransactionData()
  const [budgets, setBudgets] = useState<Budget[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => store.budgets.subscribe(setBudgets, () => setFailed(true)), [store, attempt])
  function retryBudgets() {
    setBudgets(null)
    setFailed(false)
    setAttempt(value => value + 1)

  }
  function retry() {
    retryBudgets()
    transaction.retry()
  }
  return {
    budgets, data: transaction.data, failed: failed || transaction.failed, retry,
    budgetFailed: failed, retryBudgets, ledgerFailed: transaction.failed, retryLedger: transaction.retry,
  }
}
