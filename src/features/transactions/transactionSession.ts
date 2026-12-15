import { createContext, useContext } from 'react'
import type { Transaction } from '@/data/types'

export interface ListSnapshot {
  scroll: number
  search: string
  wallet: string
  category: string
  type: string
  period: string
  imported: Set<string> | null
}

export const TransactionSession = createContext<{
  history: Map<string, ListSnapshot>
  deleted(items: Transaction[]): void
} | null>(null)

export function useTransactionSession() {
  const session = useContext(TransactionSession)
  if (!session) throw Error('Missing transaction session')
  return session
}
