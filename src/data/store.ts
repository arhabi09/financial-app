import type { BalanceAdjustment, Budget, Category, RecurringDue, RecurringRule, SavingsGoal, Transaction, UserProfile, Wallet } from './types'

export type Unsubscribe = () => void

/** One Firestore subcollection (or its in-memory twin). Writes resolve once applied locally. */
export interface CollectionRepo<T extends { id: string }> {
  /** Called immediately with the current items, then on every change. */
  subscribe(onChange: (items: T[]) => void, onReadError?: (error: Error) => void): Unsubscribe
  get(id: string): Promise<T | undefined>
  /** The caller supplies the id. */
  create(item: T): Promise<void>
  /** A key set to `undefined` deletes that field. */
  update(id: string, patch: Partial<Omit<T, 'id'>>): Promise<void>
  remove(id: string): Promise<void>
}

export const LEDGER_REVISION_ID = '_ledger'

export interface LedgerSnapshot {
  items: Transaction[]
  revision: string | null
  pendingIds: ReadonlySet<string>
}

export interface LedgerChange {
  put: Transaction[]
  remove: string[]
}

export interface LedgerImport {
  /** Opening balances used to validate a bank statement preview. */
  openingBalances?: Record<string, number>
  wallets: Wallet[]
  categories: Category[]
  transactions: Transaction[]
}

export interface RejectedLedgerChange {
  id: string
  change: LedgerChange
}

export interface LedgerRepo {
  subscribe: CollectionRepo<Transaction>['subscribe']
  subscribeLedger(onChange: (snapshot: LedgerSnapshot) => void, onReadError?: (error: Error) => void): Unsubscribe
  /** Queue an atomic change. Server rejections are reported through onWriteError. */
  commit(expectedRevision: string | null, change: LedgerChange): Promise<void>
  subscribeRejected(onChange: (changes: RejectedLedgerChange[]) => void): Unsubscribe
  dismissRejected(id: string): void
}

export interface ProfileRepo {
  subscribe(onChange: (profile: UserProfile) => void): Unsubscribe
  /** Defaults to `{ language: 'id', theme: 'system' }`. */
  get(): Promise<UserProfile>
  update(patch: Partial<Omit<UserProfile, 'seededAt'>>): Promise<void>
}

export type SavingsGoalIdentity = Pick<SavingsGoal, 'id' | 'generation'>
export type SavingsGoalPatch = Partial<Pick<SavingsGoal, 'name' | 'amount' | 'icon' | 'deadline' | 'completedAt'>>

export interface SavingsGoalRepo extends Pick<CollectionRepo<SavingsGoal>, 'subscribe' | 'get'> {
  /** Create a goal, optionally creating its wallet in the same operation. Requires a connection. */
  create(goal: SavingsGoal, newWallet?: Wallet): Promise<void>
  update(goal: SavingsGoalIdentity, patch: SavingsGoalPatch): Promise<void>
  remove(goal: SavingsGoalIdentity): Promise<void>
}

export interface DataStore {
  wallets: CollectionRepo<Wallet>
  categories: CollectionRepo<Category>
  transactions: LedgerRepo
  /** Commit an XLSX import atomically and wait for the server. */
  importTransactions(expectedRevision: string | null, data: LedgerImport): Promise<void>
  /** Save a reconciliation against the ledger and opening balance shown to the user. */
  reconcileWallet(expectedRevision: string | null, openingBalance: number, adjustment: BalanceAdjustment): Promise<void>
  budgets: CollectionRepo<Budget>
  goals: SavingsGoalRepo
  recurring: CollectionRepo<RecurringRule>
  recurringDue: CollectionRepo<RecurringDue>
  profile: ProfileRepo
  /** Creates the default categories once per user; safe to call repeatedly and concurrently. */
  seedDefaults(): Promise<void>
  /** True while local changes have not yet reached the server. */
  subscribePending(onChange: (pending: boolean) => void): Unsubscribe
  /** Server-side failures of writes that already resolved locally. */
  onWriteError(handler: (error: Error) => void): Unsubscribe
}

export const DEFAULT_PROFILE: UserProfile = { language: 'id', theme: 'system' }
