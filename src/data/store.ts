import type { Budget, Category, Transaction, UserProfile, Wallet } from './types'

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

export interface ProfileRepo {
  subscribe(onChange: (profile: UserProfile) => void): Unsubscribe
  /** Defaults to `{ language: 'id', theme: 'system' }`. */
  get(): Promise<UserProfile>
  update(patch: Partial<Omit<UserProfile, 'seededAt'>>): Promise<void>
}

export interface DataStore {
  wallets: CollectionRepo<Wallet>
  categories: CollectionRepo<Category>
  transactions: CollectionRepo<Transaction>
  budgets: CollectionRepo<Budget>
  profile: ProfileRepo
  /** Creates the default categories once per user; safe to call repeatedly and concurrently. */
  seedDefaults(): Promise<void>
  /** True while local changes have not yet reached the server. */
  subscribePending(onChange: (pending: boolean) => void): Unsubscribe
  /** Server-side failures of writes that already resolved locally. */
  onWriteError(handler: (error: Error) => void): Unsubscribe
}

export const DEFAULT_PROFILE: UserProfile = { language: 'id', theme: 'system' }
