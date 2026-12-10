import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-financial-app',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  })
})
afterAll(() => env.cleanup())
beforeEach(() => env.clearFirestore())

const alice = () => env.authenticatedContext('alice').firestore()
const bob = () => env.authenticatedContext('bob').firestore()
const anon = () => env.unauthenticatedContext().firestore()

const now = '2026-11-13T00:00:00.000Z'
const wallet = { name: 'Tunai', type: 'cash', initialBalance: 50000, icon: 'wallet', color: '#000', archived: false, createdAt: now }
const tx = { type: 'expense', amount: 25000, walletId: 'w1', categoryId: 'default-food', date: '2026-11-13', note: '', createdAt: now, updatedAt: now }
const budget = { name: 'Makan', amount: 1000000, categoryIds: ['default-food'], period: 'monthly', startDay: 1, archived: false, createdAt: now }
const category = { name: 'food', nameKey: 'category.food', type: 'expense', icon: 'utensils', color: '#f97316', archived: false, createdAt: now }

function writeTransaction(fields: Record<string, unknown>) {
  const db = alice()
  const batch = writeBatch(db)
  batch.set(doc(db, 'users/alice/transactions/_ledger'), { token: randomUUID(), previous: null })
  batch.set(doc(db, 'users/alice/transactions/t1'), fields)
  return batch.commit()
}

test('transaction writes require a matching ledger update', async () => {
  await assertFails(setDoc(doc(alice(), 'users/alice/transactions/t1'), tx))
  await assertSucceeds(writeTransaction(tx))
  await assertFails(writeTransaction(tx))
})

test('owner can read and write own profile and subcollections', async () => {
  await assertSucceeds(setDoc(doc(alice(), 'users/alice'), { language: 'id', theme: 'system' }))
  await assertSucceeds(getDoc(doc(alice(), 'users/alice')))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/wallets/w1'), wallet))
  await assertSucceeds(getDoc(doc(alice(), 'users/alice/wallets/w1')))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/categories/default-food'), category))
  await assertSucceeds(writeTransaction(tx))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/budgets/b1'), budget))
})

test('other user cannot read or write', async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'users/alice/wallets/w1'), wallet))
  await assertFails(getDoc(doc(bob(), 'users/alice/wallets/w1')))
  await assertFails(getDoc(doc(bob(), 'users/alice')))
  await assertFails(setDoc(doc(bob(), 'users/alice/wallets/w2'), wallet))
  await assertFails(setDoc(doc(bob(), 'users/alice'), { language: 'en' }))
})

test('unauthenticated is denied everywhere', async () => {
  await assertFails(getDoc(doc(anon(), 'users/alice')))
  await assertFails(setDoc(doc(anon(), 'users/alice/wallets/w1'), wallet))
})

test('paths outside users/{uid} are denied', async () => {
  await assertFails(setDoc(doc(alice(), 'other/x'), { a: 1 }))
  await assertFails(getDoc(doc(alice(), 'other/x')))
})

test('transaction amount must be a non-negative integer', async () => {
  await assertFails(writeTransaction({ ...tx, amount: -1 }))
  await assertFails(writeTransaction({ ...tx, amount: 1.5 }))
  await assertFails(writeTransaction({ ...tx, amount: '25000' }))
  await assertSucceeds(writeTransaction({ ...tx, amount: 25000 }))
})

test('transaction type must be income|expense|transfer', async () => {
  await assertFails(writeTransaction({ ...tx, type: 'gift' }))
  const { categoryId: _category, ...rest } = tx
  await assertFails(writeTransaction({ ...rest, type: 'transfer', toWalletId: 'w1' }))
  await assertSucceeds(writeTransaction({ ...rest, type: 'transfer', toWalletId: 'w2' }))
})

test('wallet initialBalance must be a non-negative integer', async () => {
  await assertFails(setDoc(doc(alice(), 'users/alice/wallets/w1'), { ...wallet, initialBalance: 1.5 }))
  await assertFails(setDoc(doc(alice(), 'users/alice/wallets/w1'), { ...wallet, initialBalance: -50000 }))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/wallets/w1'), { ...wallet, initialBalance: 0 }))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/wallets/w1'), { ...wallet, initialBalance: 50000 }))
})

test('wallet type must be cash|bank|ewallet|savings|other', async () => {
  await assertFails(setDoc(doc(alice(), 'users/alice/wallets/w1'), { ...wallet, type: 'crypto' }))
})

test('category type must be income|expense', async () => {
  await assertFails(setDoc(doc(alice(), 'users/alice/categories/c1'), { ...category, type: 'transfer' }))
})

test('budget amount must be a non-negative integer', async () => {
  await assertFails(setDoc(doc(alice(), 'users/alice/budgets/b1'), { ...budget, amount: -1 }))
  await assertFails(setDoc(doc(alice(), 'users/alice/budgets/b1'), { ...budget, amount: 0.5 }))
  await assertFails(setDoc(doc(alice(), 'users/alice/budgets/b1'), { ...budget, period: 'yearly' }))
})

test('profile language must be id|en and theme light|dark|system', async () => {
  await assertFails(setDoc(doc(alice(), 'users/alice'), { language: 'fr' }))
  await assertFails(setDoc(doc(alice(), 'users/alice'), { theme: 'blue' }))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice'), { seededAt: now }))
})

test('unknown subcollections are denied', async () => {
  await assertFails(setDoc(doc(alice(), 'users/alice/secrets/x'), { a: 1 }))
})

test('opening balance can increase but cannot decrease on an existing wallet', async () => {
  const ref = doc(alice(), 'users/alice/wallets/w1')
  await assertSucceeds(setDoc(ref, wallet))
  await assertFails(setDoc(ref, { ...wallet, initialBalance: 20000 }))
  await assertSucceeds(setDoc(ref, { ...wallet, name: 'Cash' }))
  await assertSucceeds(setDoc(ref, { ...wallet, initialBalance: 70000 }))
})

test('linked fees require a matching transfer and its deletion cannot leave the fee behind', async () => {
  const db = alice()
  const root = 'users/alice/transactions'
  const revision = doc(db, root + '/_ledger')
  const transferRef = doc(db, root + '/transfer')
  const feeRef = doc(db, root + '/fee-transfer')
  const fee = { ...tx, categoryId: 'default-adminFee', linkedTransferId: 'transfer' }
  const { categoryId: _category, ...transfer } = tx
  const first = randomUUID()

  const orphan = writeBatch(db)
  orphan.set(revision, { token: randomUUID(), previous: null })
  orphan.set(feeRef, fee)
  await assertFails(orphan.commit())

  const paired = writeBatch(db)
  paired.set(revision, { token: first, previous: null })
  paired.set(transferRef, { ...transfer, type: 'transfer', toWalletId: 'w2' })
  paired.set(feeRef, fee)
  await assertSucceeds(paired.commit())

  const partialDelete = writeBatch(db)
  partialDelete.set(revision, { token: randomUUID(), previous: first })
  partialDelete.delete(transferRef)
  await assertFails(partialDelete.commit())

  const pairedDelete = writeBatch(db)
  pairedDelete.set(revision, { token: randomUUID(), previous: first })
  pairedDelete.delete(transferRef)
  pairedDelete.delete(feeRef)
  await assertSucceeds(pairedDelete.commit())
})

test('budget validates its configured cycle and category selection', async () => {
  const ref = doc(alice(), 'users/alice/budgets/b1')
  await assertFails(setDoc(ref, { ...budget, startDay: 29 }))
  await assertFails(setDoc(ref, { ...budget, categoryIds: [] }))
  await assertFails(setDoc(ref, { ...budget, categoryIds: ['default-food', 'default-food'] }))
  await assertFails(setDoc(ref, { ...budget, period: 'weekly', startDay: 7 }))
  await assertSucceeds(setDoc(ref, { ...budget, period: 'weekly', startDay: 0 }))
  const { startDay: _startDay, ...base } = budget
  await assertFails(setDoc(ref, { ...base, period: 'custom', startDate: '2026-12-31', endDate: '2026-12-01' }))
  await assertFails(setDoc(ref, { ...base, period: 'custom', startDate: '2026-02-01', endDate: '2026-02-30' }))
  await assertFails(setDoc(ref, { ...base, period: 'custom', startDate: '2026-12-01', endDate: '2026-13-01' }))
  await assertSucceeds(setDoc(ref, { ...base, period: 'custom', startDate: '2026-12-01', endDate: '2026-12-31' }))
})

test('allows whole-Rupiah balance adjustments without categories or transfers and prevents reclassification', async () => {
  const { categoryId: _category, ...base } = tx
  const adjustment = { ...base, balanceAdjustment: true }
  await assertFails(writeTransaction({ ...adjustment, balanceAdjustment: false }))
  await assertFails(writeTransaction({ ...adjustment, categoryId: 'default-food' }))
  await assertFails(writeTransaction({ ...adjustment, type: 'transfer', toWalletId: 'w2' }))
  await assertSucceeds(writeTransaction(adjustment))

  const db = alice()
  const ledger = doc(db, 'users/alice/transactions/_ledger')
  const previous = (await getDoc(ledger)).data()!.token
  const batch = writeBatch(db)
  batch.set(ledger, { token: randomUUID(), previous })
  batch.set(doc(db, 'users/alice/transactions/t1'), tx)
  await assertFails(batch.commit())
})

const rule = {
  type: 'expense', amount: 1500000, walletId: 'w1', categoryId: 'default-bills', note: 'Sewa', frequency: 'monthly',
  interval: 1, startDate: '2026-01-31', mode: 'confirm', remindDaysBefore: 1, generatedCount: 0, paused: false,
  createdAt: now, updatedAt: now,
}

test('recurring rules must describe a valid schedule', async () => {
  const save = (fields: Record<string, unknown>) => setDoc(doc(alice(), 'users/alice/recurring/r1'), fields)
  await assertSucceeds(save(rule))
  await assertSucceeds(save({ ...rule, endDate: '2027-01-31', maxCount: 12, checkedThrough: '2026-12-09' }))
  const { categoryId: _categoryId, ...transfer } = rule
  await assertSucceeds(save({ ...transfer, type: 'transfer', toWalletId: 'w2' }))
  await assertFails(save({ ...transfer, type: 'transfer', toWalletId: 'w1' }))
  await assertFails(save({ ...rule, amount: 0 }))
  await assertFails(save({ ...rule, frequency: 'hourly' }))
  await assertFails(save({ ...rule, interval: 13 }))
  await assertFails(save({ ...rule, mode: 'later' }))
  await assertFails(save({ ...rule, remindDaysBefore: 2 }))
  await assertFails(save({ ...rule, startDate: '2026-02-30' }))
  await assertFails(save({ ...rule, endDate: '2025-12-31' }))
  await assertFails(setDoc(doc(bob(), 'users/alice/recurring/r1'), rule))
})

test('recurring occurrences carry their rule in their id', async () => {
  const due = { ruleId: 'r1', date: '2026-12-05', createdAt: now }
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/recurringDue/rec-r1-2026-12-05'), due))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/recurringDue/rec-r1-2026-12-05'), { ...due, date: '2026-12-12', needsReview: true }))
  await assertFails(setDoc(doc(alice(), 'users/alice/recurringDue/rec-r2-2026-12-05'), due))
  await assertFails(setDoc(doc(alice(), 'users/alice/recurringDue/rec-r1-2026-12-05'), { ...due, extra: 1 }))
  await assertFails(setDoc(doc(alice(), 'users/alice/recurringDue/rec-r1-2026-12-05'), { ...due, needsReview: false }))
  await assertSucceeds(writeTransaction({ ...tx, recurringId: 'r1' }))
})

test('savings goals belong to their owner and require a unique active savings wallet', async () => {
  const db = alice()
  const walletRef = doc(db, 'users/alice/wallets/saved')
  const goalRef = doc(db, 'users/alice/goals/saved')
  const goal = { walletId: 'saved', generation: randomUUID(), name: 'Dana darurat', icon: 'wallet', amount: 1_000_000, startDate: '2026-11-13' }

  await assertFails(setDoc(goalRef, goal))
  await assertSucceeds(setDoc(walletRef, wallet))
  await assertFails(setDoc(goalRef, goal))
  const batch = writeBatch(db)
  batch.set(walletRef, { ...wallet, type: 'savings' })
  batch.set(goalRef, goal)
  await assertSucceeds(batch.commit())

  await assertFails(getDoc(doc(bob(), goalRef.path)))
  await assertFails(setDoc(doc(bob(), goalRef.path), goal))
  await assertFails(setDoc(doc(db, 'users/alice/goals/duplicate'), goal))
  await assertFails(updateDoc(goalRef, { deadline: '2027-02-29' }))
  await assertFails(updateDoc(walletRef, { archived: true }))
  await assertFails(updateDoc(walletRef, { type: 'cash' }))
  await assertFails(deleteDoc(walletRef))
  await assertFails(updateDoc(goalRef, { completedAt: '' }))
  await assertSucceeds(updateDoc(goalRef, { completedAt: now }))
  await assertFails(updateDoc(goalRef, { name: 'Changed after completion' }))
  await assertSucceeds(updateDoc(walletRef, { archived: true }))
  await assertSucceeds(deleteDoc(goalRef))
  await assertSucceeds(getDoc(walletRef))
})
