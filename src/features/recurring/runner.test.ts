import { createMemoryStore } from '@/data/memory/memoryStore'
import type { DataStore, LedgerSnapshot } from '@/data/store'
import type { Category, RecurringDue, RecurringRule, Wallet } from '@/data/types'
import { generateDues, pendingDues, recordAutomatic, type RecurringState } from './runner'

const wallet: Wallet = {
  id: 'bank', name: 'BCA', type: 'bank', initialBalance: 5_000_000, icon: 'landmark', color: '#000', archived: false, createdAt: 'x',
}
const category: Category = { id: 'default-bills', name: 'Tagihan', type: 'expense', icon: 'receipt', color: '#000', archived: false, createdAt: 'x' }
const rule = (patch: Partial<RecurringRule> = {}): RecurringRule => ({
  id: 'kos', type: 'expense', amount: 1_500_000, walletId: 'bank', categoryId: 'default-bills', note: 'Sewa kos',
  frequency: 'monthly', interval: 1, startDate: '2026-10-05', mode: 'confirm', generatedCount: 0, paused: false,
  createdAt: 'x', updatedAt: 'x', ...patch,
})

async function read(store: DataStore) {
  const take = <T,>(subscribe: (listener: (value: T) => void) => () => void) => new Promise<T>(resolve => {
    const off = subscribe(value => { queueMicrotask(() => off()); resolve(value) })
  })
  const ledger = await take<LedgerSnapshot>(listener => store.transactions.subscribeLedger(listener))
  const rules = await take<RecurringRule[]>(listener => store.recurring.subscribe(listener))
  const dues = await take<RecurringDue[]>(listener => store.recurringDue.subscribe(listener))
  const wallets = await take<Wallet[]>(listener => store.wallets.subscribe(listener))
  const categories = await take<Category[]>(listener => store.categories.subscribe(listener))
  return { ledger, rules, dues, wallets, categories } satisfies RecurringState
}

async function setup(...rules: RecurringRule[]) {
  const store = createMemoryStore()
  await store.wallets.create(wallet)
  await store.categories.create(category)
  for (const item of rules) await store.recurring.create(item)
  return store
}

test('creates each missed occurrence once and records where it stopped', async () => {
  const store = await setup(rule())
  await generateDues(store, await read(store), '2026-12-09')
  await generateDues(store, await read(store), '2026-12-09')
  const state = await read(store)
  expect(state.dues.map(due => due.id).sort()).toEqual(['rec-kos-2026-10-05', 'rec-kos-2026-11-05', 'rec-kos-2026-12-05'])
  expect(state.rules[0]).toMatchObject({ checkedThrough: '2026-12-09', generatedCount: 3 })
  expect(pendingDues(state).map(due => due.date)).toEqual(['2026-10-05', '2026-11-05', '2026-12-05'])
})

test('skips paused rules and rules whose wallet was archived', async () => {
  const store = await setup(rule({ id: 'paused', paused: true }), rule({ id: 'gone', walletId: 'missing' }))
  await generateDues(store, await read(store), '2026-12-09')
  const state = await read(store)
  expect(state.dues).toEqual([])
  expect(state.rules.every(item => item.checkedThrough === undefined)).toBe(true)
})

test('records automatic occurrences in one change and clears them once saved', async () => {
  const store = await setup(rule({ id: 'gaji', type: 'income', categoryId: 'default-bills', mode: 'auto', amount: 8_000_000 }))
  await generateDues(store, await read(store), '2026-11-30')
  await recordAutomatic(store, await read(store), new Set())
  let state = await read(store)
  expect(state.ledger.items.map(item => [item.id, item.amount, item.recurringId])).toEqual([
    ['rec-gaji-2026-10-05', 8_000_000, 'gaji'], ['rec-gaji-2026-11-05', 8_000_000, 'gaji'],
  ])
  expect(pendingDues(state)).toEqual([])
  await recordAutomatic(store, state, new Set())
  state = await read(store)
  expect(state.dues).toEqual([])
})

test('hands an automatic payment the wallet cannot cover to the user', async () => {
  const store = await setup(rule({ mode: 'auto', amount: 3_000_000 }))
  await generateDues(store, await read(store), '2026-11-30')
  await recordAutomatic(store, await read(store), new Set())
  const state = await read(store)
  expect(state.ledger.items.map(item => item.date)).toEqual(['2026-10-05'])
  expect(pendingDues(state)).toEqual([expect.objectContaining({ date: '2026-11-05', needsReview: true })])
})
