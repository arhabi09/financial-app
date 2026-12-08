import type { Language } from '@/i18n'

/** Whole Rupiah, never fractional. */
export type Rupiah = number
/** Calendar date `YYYY-MM-DD`. */
export type IsoDate = string
/** Timestamp from `new Date().toISOString()`. */
export type IsoDateTime = string

export type WalletType = 'cash' | 'bank' | 'ewallet' | 'other'

export interface Wallet {
  id: string
  name: string
  type: WalletType
  initialBalance: Rupiah
  icon: string
  color: string
  archived: boolean
  createdAt: IsoDateTime
}

export type CategoryType = 'income' | 'expense'

export interface Category {
  id: string
  name: string
  /** i18n key for default categories; cleared when the user renames it. */
  nameKey?: string
  type: CategoryType
  icon: string
  color: string
  archived: boolean
  createdAt: IsoDateTime
}

export type TransactionType = 'income' | 'expense' | 'transfer'

export interface Transaction {
  id: string
  type: TransactionType
  amount: Rupiah
  /** A reconciliation entry changes wallet balance without counting as cash flow. */
  balanceAdjustment?: true
  walletId: string
  /** Destination wallet, transfers only. */
  toWalletId?: string
  /** Null/undefined for transfers. */
  categoryId?: string
  /** On an admin-fee expense: the transfer it belongs to. */
  linkedTransferId?: string
  date: IsoDate
  note: string
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
}

export type BalanceAdjustment = Transaction & {
  type: CategoryType
  balanceAdjustment: true
}

export type BudgetPeriod = 'monthly' | 'weekly' | 'custom'

export interface Budget {
  id: string
  name: string
  amount: Rupiah
  categoryIds: string[]
  period: BudgetPeriod
  /** monthly: day of month 1–28; weekly: weekday 0 (Sunday)–6. */
  startDay?: number
  /** custom only. */
  startDate?: IsoDate
  endDate?: IsoDate
  archived: boolean
  createdAt: IsoDateTime
}

export type Theme = 'light' | 'dark' | 'system'

/** Per-user profile document `users/{uid}`. */
export interface UserProfile {
  language: Language
  theme: Theme
  /** Set once default categories have been created. */
  seededAt?: IsoDateTime
}
