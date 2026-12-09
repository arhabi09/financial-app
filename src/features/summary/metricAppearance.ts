import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react'

export type SummaryMetric = 'balance' | 'income' | 'expense'

export const metricAppearance = {
  balance: { icon: Wallet, card: 'kantong-balance', tone: '' },
  income: { icon: ArrowDownLeft, card: 'bg-income-soft', tone: 'text-income-ink' },
  expense: { icon: ArrowUpRight, card: 'bg-expense-soft', tone: 'text-expense-ink' },
} as const
