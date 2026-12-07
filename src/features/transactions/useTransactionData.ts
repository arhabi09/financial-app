import { useEffect, useState } from 'react'
import { useStore } from '@/data/StoreProvider'
import type { LedgerSnapshot } from '@/data/store'
import type { Category, Wallet } from '@/data/types'

export function useTransactionData() {
  const store = useStore()
  const [wallets, setWallets] = useState<Wallet[] | null>(null)
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [ledger, setLedger] = useState<LedgerSnapshot | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const onError = () => setFailed(true)
    const off = [
      store.wallets.subscribe(setWallets, onError),
      store.categories.subscribe(setCategories, onError),
      store.transactions.subscribeLedger(setLedger, onError),
    ]
    return () => off.forEach(unsubscribe => unsubscribe())
  }, [store, attempt])

  function retry() {
    setWallets(null)
    setCategories(null)
    setLedger(null)
    setFailed(false)
    setAttempt(previous => previous + 1)
  }

  return {
    data: wallets && categories && ledger ? { wallets, categories, ...ledger } : null,
    failed,
    retry,
  }
}

export type TransactionData = NonNullable<ReturnType<typeof useTransactionData>['data']>
