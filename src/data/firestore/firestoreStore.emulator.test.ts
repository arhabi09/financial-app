import { readLedger, runLedgerContract } from '../ledgerContract'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth'
import {
  connectFirestoreEmulator,
  disableNetwork,
  enableNetwork,
  initializeFirestore,
  memoryLocalCache,
  terminate,
  waitForPendingWrites,
  type Firestore,
} from 'firebase/firestore'
import { runStoreContract } from '../contract'
import type { BalanceAdjustment, Wallet } from '../types'
import { createFirestoreStore } from './firestoreStore'

let app: FirebaseApp
let db: Firestore
let counter = 0

/** Fresh app + signed-in emulator user per test, so tests never share data. */
async function freshStore() {
  if (app) {
    await terminate(db)
    await deleteApp(app)
  }
  app = initializeApp({ projectId: 'demo-financial-app', apiKey: 'demo-key' }, `t${++counter}`)
  db = initializeFirestore(app, { localCache: memoryLocalCache() })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  const auth = getAuth(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  const cred = await createUserWithEmailAndPassword(
    auth,
    `u${Date.now()}-${counter}@example.com`,
    'password123',
  )
  return createFirestoreStore(db, cred.user.uid)
}

afterAll(async () => {
  if (app) {
    await terminate(db)
    await deleteApp(app)
  }
})

describe('firestore store contract', () => {
  runStoreContract(freshStore)
})

const wallet: Wallet = {
  id: 'w-offline',
  name: 'Tunai',
  type: 'cash',
  initialBalance: 0,
  icon: 'wallet',
  color: '#22c55e',
  archived: false,
  createdAt: '2026-11-13T00:00:00.000Z',
}

test('create resolves while offline', async () => {
  const store = await freshStore()
  await disableNetwork(db)
  const started = Date.now()
  await expect(store.wallets.create(wallet)).resolves.toBeUndefined()
  expect(Date.now() - started).toBeLessThan(1000)
  expect(await store.wallets.get('w-offline')).toEqual(wallet)
  await enableNetwork(db)
})

test('subscribePending is true until server acks', async () => {
  const store = await freshStore()
  const seen: boolean[] = []
  const off = store.subscribePending((p) => seen.push(p))
  await disableNetwork(db)
  await store.wallets.create(wallet)
  await vi.waitFor(() => expect(seen.at(-1)).toBe(true))
  await enableNetwork(db)
  await vi.waitFor(() => expect(seen.at(-1)).toBe(false), { timeout: 10000 })
  off()
})

describe('Firestore transaction ledger', () => {
  runLedgerContract(freshStore)
})

test('offline transaction appears pending and clears after synchronization', async () => {
  const store = await freshStore()
  const start = await readLedger(store, snapshot => snapshot.items.length === 0)
  const transaction = {
    id: 'offline-income', type: 'income' as const, amount: 15000,
    walletId: 'w1', categoryId: 'default-salary', note: '',
    date: '2026-11-13', createdAt: '2026-11-13T00:00:00.000Z', updatedAt: '2026-11-13T00:00:00.000Z',
  }
  await disableNetwork(db)
  try {
    await store.transactions.commit(start.revision, { put: [transaction], remove: [] })
    const pending = await readLedger(store, snapshot => snapshot.pendingIds.has(transaction.id))
    expect(pending.items).toEqual([transaction])
  } finally {
    await enableNetwork(db)
  }
  const synced = await readLedger(store, snapshot => snapshot.items.length === 1 && !snapshot.pendingIds.size)
  expect(synced.items).toEqual([transaction])
})

test('imports a large ledger atomically and rejects a stale import without creating its wallets', async () => {
  const store = await freshStore()
  const start = await readLedger(store, snapshot => snapshot.items.length === 0)
  const category = {
    id: 'imported-cat', name: 'Gaji', type: 'income' as const, icon: 'tag',
    color: '#2563eb', archived: false, createdAt: wallet.createdAt,
  }
  const records = Array.from({ length: 35 }, (_, index) => ({
    id: `famfina-${index}`, type: 'income' as const, amount: 10000, walletId: wallet.id,
    categoryId: category.id, note: '', date: '2023-05-25',
    createdAt: wallet.createdAt, updatedAt: wallet.createdAt,
  }))
  await store.importTransactions(start.revision, { wallets: [wallet], categories: [category], transactions: records })
  await readLedger(store, snapshot => snapshot.items.length === records.length)
  expect(await store.wallets.get(wallet.id)).toEqual(wallet)
  expect(await store.categories.get(category.id)).toEqual(category)
  await expect(store.importTransactions(start.revision, {
    wallets: [{ ...wallet, id: 'stale-wallet' }], categories: [], transactions: [],
  })).rejects.toThrow('import-stale')
  expect(await store.wallets.get('stale-wallet')).toBeUndefined()
})

test('reconciliation saves against the viewed opening balance and only one confirmation per ledger revision', async () => {
  const store = await freshStore()
  await store.wallets.create(wallet)
  await waitForPendingWrites(db)
  const start = await readLedger(store, snapshot => snapshot.items.length === 0)
  const adjustment: BalanceAdjustment = {
    id: 'adjustment', type: 'income', walletId: wallet.id, balanceAdjustment: true, amount: 10000,
    date: '2026-11-13', note: 'Counted cash', createdAt: wallet.createdAt, updatedAt: wallet.createdAt,
  }
  await store.wallets.update(wallet.id, { initialBalance: 5000 })
  await waitForPendingWrites(db)
  await expect(store.reconcileWallet(start.revision, wallet.initialBalance, adjustment)).rejects.toThrow('reconcile-stale')

  const results = await Promise.allSettled([
    store.reconcileWallet(start.revision, 5000, adjustment),
    store.reconcileWallet(start.revision, 5000, { ...adjustment, id: 'other-device' }),
  ])
  expect(results.map(result => result.status).sort()).toEqual(['fulfilled', 'rejected'])
  const synced = await readLedger(store, snapshot => snapshot.items.length === 1)
  expect(synced.items[0]).toMatchObject({ amount: 10000, balanceAdjustment: true })
  expect((await store.wallets.get(wallet.id))?.initialBalance).toBe(5000)
})

test('concurrent goal creation reserves the savings wallet once and never replaces its goal', async () => {
  const store = await freshStore()
  const savings: Wallet = { ...wallet, id: 'w-savings', type: 'savings' }
  const goal = {
    id: savings.id, walletId: savings.id, generation: crypto.randomUUID(), name: 'Dana darurat', icon: 'wallet',
    amount: 1_000_000, startDate: '2026-11-13',
  }
  const results = await Promise.allSettled([
    store.goals.create(goal, savings),
    store.goals.create({ ...goal, amount: 2_000_000 }, savings),
  ])
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  expect(await store.wallets.get(savings.id)).toEqual(savings)
  const saved = await store.goals.get(goal.id)
  expect(saved?.amount).toBe(results[0].status === 'fulfilled' ? 1_000_000 : 2_000_000)

  expect(saved).toBeDefined()
  await store.goals.remove(saved!)
  const next = { ...goal, generation: crypto.randomUUID() }
  await store.goals.create(next)
  await expect(store.goals.update(saved!, { name: 'Stale rename' })).rejects.toThrow('changed')
  await expect(store.goals.remove(saved!)).rejects.toThrow('changed')
  expect(await store.goals.get(goal.id)).toEqual(next)

  const other: Wallet = { ...savings, id: 'other' }
  await expect(store.goals.create({ ...goal, id: other.id, walletId: other.id, amount: 0 }, other)).rejects.toThrow()
  expect(await store.wallets.get(other.id)).toBeUndefined()
})

test('bank import rejects a changed opening balance even when the ledger revision is unchanged', async () => {
  const store = await freshStore()
  await store.wallets.create({ ...wallet, initialBalance: 100000 })
  await store.seedDefaults()
  await waitForPendingWrites(db)
  const start = await readLedger(store, snapshot => !snapshot.items.length)
  const statement = {
    wallets: [], categories: [], openingBalances: { [wallet.id]: 100000 },
    transactions: [{
      id: 'bank-row-ref', type: 'expense' as const, amount: 50000, walletId: wallet.id,
      categoryId: 'default-food', note: 'Kopi', date: '2026-12-15', createdAt: wallet.createdAt, updatedAt: wallet.createdAt,
    }],
  }
  await store.wallets.update(wallet.id, { initialBalance: 120000 })
  await waitForPendingWrites(db)
  expect((await store.wallets.get(wallet.id))?.initialBalance).toBe(120000)
  await expect(store.importTransactions(start.revision, statement)).rejects.toThrow('import-stale')
  expect((await readLedger(store, snapshot => !snapshot.items.length)).revision).toBe(start.revision)
})
