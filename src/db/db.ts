import Dexie, { type EntityTable } from 'dexie'
import { buildDefaultCategories } from './seed'
import type { Budget, Category, Settings, Transaction, Wallet } from './types'

export class AppDB extends Dexie {
  wallets!: EntityTable<Wallet, 'id'>
  categories!: EntityTable<Category, 'id'>
  transactions!: EntityTable<Transaction, 'id'>
  budgets!: EntityTable<Budget, 'id'>
  settings!: EntityTable<Settings, 'key'>

  constructor() {
    super('financial-app')
    // Booleans are not valid IndexedDB keys, so `archived` is not indexed.
    this.version(1).stores({
      wallets: 'id',
      categories: 'id, type',
      transactions: 'id, date, type, walletId, toWalletId, categoryId, linkedTransferId',
      budgets: 'id',
      settings: 'key',
    })
    // Runs only when the database is created for the first time, so reopening never duplicates.
    this.on('populate', (tx) => tx.table('categories').bulkAdd(buildDefaultCategories()))
  }
}

export const db = new AppDB()
