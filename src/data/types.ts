import type { Language } from '@/i18n'

/** Whole Rupiah, never fractional. */
export type Rupiah = number
/** Calendar date `YYYY-MM-DD`. */
export type IsoDate = string
/** Timestamp from `new Date().toISOString()`. */
export type IsoDateTime = string

export type WalletType = 'cash' | 'bank' | 'ewallet' | 'savings' | 'other'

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
  /** The recurring schedule that created this transaction. */
  recurringId?: string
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

export interface SavingsGoal {
  /** The linked wallet ID doubles as the document ID. */
  id: string
  walletId: string
  generation: string
  name: string
  icon: string
  amount: Rupiah
  startDate: IsoDate
  deadline?: IsoDate
  completedAt?: IsoDateTime
}

export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly'
export type RecurringMode = 'confirm' | 'auto'

/**
 * A transaction repeated on a schedule anchored to `startDate`: weekly on its weekday, monthly on
 * its day of the month (moved to the last day of shorter months), yearly on its date.
 */
export interface RecurringRule {
  id: string
  type: TransactionType
  amount: Rupiah
  walletId: string
  toWalletId?: string
  categoryId?: string
  note: string
  frequency: RecurringFrequency
  /** Every N periods, 1–12. */
  interval: number
  startDate: IsoDate
  endDate?: IsoDate
  /** Stop after this many occurrences. */
  maxCount?: number
  mode: RecurringMode
  /** Days before the due date to remind: 0, 1 or 3. Absent for no reminder. */
  remindDaysBefore?: number
  /** Occurrences up to and including this date have been generated. */
  checkedThrough?: IsoDate
  generatedCount: number
  paused: boolean
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
}

/** A generated occurrence waiting to become a transaction. Its id is also the transaction's id. */
export interface RecurringDue {
  id: string
  ruleId: string
  date: IsoDate
  /** An automatic occurrence that could not be recorded and needs the user. */
  needsReview?: true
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
