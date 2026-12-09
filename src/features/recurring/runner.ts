import type { DataStore, LedgerSnapshot } from '@/data/store'
import type { Category, IsoDate, RecurringDue, RecurringRule, Transaction, Wallet } from '@/data/types'
import { checkBalances } from '@/features/transactions/ledger'
import { dueFor, planRecurring, transactionFor } from './schedule'

export interface RecurringState {
  rules: RecurringRule[]
  dues: RecurringDue[]
  wallets: Wallet[]
  categories: Category[]
  ledger: LedgerSnapshot
}

/** A rule whose wallet or category was archived or deleted waits until the user fixes it. */
export function ruleProblem(rule: RecurringRule, wallets: Wallet[], categories: Category[]) {
  const usable = (id: string | undefined) => wallets.some(wallet => wallet.id === id && !wallet.archived)
  if (!usable(rule.walletId)) return 'wallet'
  if (rule.type === 'transfer' && !usable(rule.toWalletId)) return 'wallet'
  if (rule.type !== 'transfer' && !categories.some(category => category.id === rule.categoryId && !category.archived)) return 'category'
}

/** Creates the occurrences that fell due since each rule was last checked. */
export async function generateDues(store: DataStore, state: RecurringState, today: IsoDate) {
  const known = new Set([...state.dues.map(due => due.id), ...state.ledger.items.map(item => item.id)])
  const now = new Date().toISOString()
  for (const rule of state.rules) {
    if (rule.paused || rule.checkedThrough === today || ruleProblem(rule, state.wallets, state.categories)) continue
    const plan = planRecurring(rule, today)
    for (const date of plan.dates) {
      const due = dueFor(rule, date, now)
      if (!known.has(due.id)) await store.recurringDue.create(due)
    }
    await store.recurring.update(rule.id, {
      checkedThrough: plan.checkedThrough, generatedCount: plan.generatedCount, updatedAt: now,
    })
  }
}

/**
 * Records automatic occurrences in one ledger change. An occurrence the wallet cannot cover is
 * handed to the user instead. A due is removed once the server has its transaction.
 */
export async function recordAutomatic(store: DataStore, state: RecurringState, attempted: Set<string>) {
  const rules = new Map(state.rules.map(rule => [rule.id, rule]))
  const recorded = new Map(state.ledger.items.map(item => [item.id, item]))
  const put: Transaction[] = []
  const now = new Date().toISOString()
  const automatic = state.dues
    .filter(due => rules.get(due.ruleId)?.mode === 'auto' && !due.needsReview)
    .sort((a, b) => a.date.localeCompare(b.date))
  for (const due of automatic) {
    if (recorded.has(due.id)) {
      if (!state.ledger.pendingIds.has(due.id)) await store.recurringDue.remove(due.id)
      continue
    }
    const rule = rules.get(due.ruleId)!
    if (attempted.has(due.id) || rule.paused || ruleProblem(rule, state.wallets, state.categories)) continue
    const item = transactionFor(rule, due, now)
    if (checkBalances(state.wallets, state.ledger.items, { put: [...put, item], remove: [] })) {
      await store.recurringDue.update(due.id, { needsReview: true })
      continue
    }
    put.push(item)
  }
  if (!put.length) return
  put.forEach(item => attempted.add(item.id))
  await store.transactions.commit(state.ledger.revision, { put, remove: [] })
}

/** Occurrences the user must act on: confirm-mode ones and automatic ones that failed. */
export function pendingDues(state: Pick<RecurringState, 'rules' | 'dues'>) {
  const rules = new Map(state.rules.map(rule => [rule.id, rule]))
  return state.dues
    .filter(due => rules.has(due.ruleId) && (rules.get(due.ruleId)!.mode === 'confirm' || due.needsReview))
    .sort((a, b) => a.date.localeCompare(b.date))
}
