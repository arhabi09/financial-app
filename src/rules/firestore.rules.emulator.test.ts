import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc } from 'firebase/firestore'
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

test('owner can read and write own profile and subcollections', async () => {
  await assertSucceeds(setDoc(doc(alice(), 'users/alice'), { language: 'id', theme: 'system' }))
  await assertSucceeds(getDoc(doc(alice(), 'users/alice')))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/wallets/w1'), wallet))
  await assertSucceeds(getDoc(doc(alice(), 'users/alice/wallets/w1')))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/categories/default-food'), category))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/transactions/t1'), tx))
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
  await assertFails(setDoc(doc(alice(), 'users/alice/transactions/t1'), { ...tx, amount: -1 }))
  await assertFails(setDoc(doc(alice(), 'users/alice/transactions/t1'), { ...tx, amount: 1.5 }))
  await assertFails(setDoc(doc(alice(), 'users/alice/transactions/t1'), { ...tx, amount: '25000' }))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/transactions/t1'), { ...tx, amount: 25000 }))
})

test('transaction type must be income|expense|transfer', async () => {
  await assertFails(setDoc(doc(alice(), 'users/alice/transactions/t1'), { ...tx, type: 'gift' }))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/transactions/t1'), { ...tx, type: 'transfer', toWalletId: 'w2' }))
})

test('wallet initialBalance must be a non-negative integer', async () => {
  await assertFails(setDoc(doc(alice(), 'users/alice/wallets/w1'), { ...wallet, initialBalance: 1.5 }))
  await assertFails(setDoc(doc(alice(), 'users/alice/wallets/w1'), { ...wallet, initialBalance: -50000 }))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/wallets/w1'), { ...wallet, initialBalance: 0 }))
  await assertSucceeds(setDoc(doc(alice(), 'users/alice/wallets/w1'), { ...wallet, initialBalance: 50000 }))
})

test('wallet type must be cash|bank|ewallet|other', async () => {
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
