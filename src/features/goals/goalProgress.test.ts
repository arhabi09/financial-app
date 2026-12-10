import { expect, it } from 'vitest'
import type { SavingsGoal, Transaction } from '@/data/types'
import { goalProgress } from './goalProgress'

const goal: SavingsGoal = {
  id: 'savings', walletId: 'savings', generation: 'generation', name: 'Dana darurat', icon: 'wallet',
  amount: 100_000, startDate: '2026-01-01', deadline: '2026-05-01',
}

function transfer(date: string, amount: number, deposit = true): Transaction {
  return {
    id: date, type: 'transfer', date, amount, note: '', createdAt: '', updatedAt: '',
    walletId: deposit ? 'cash' : 'savings', toWalletId: deposit ? 'savings' : 'cash',
  }
}

it('uses the wallet balance and includes withdrawals but ignores future transactions', () => {
  const result = goalProgress(goal, 10_000, [
    transfer('2026-01-15', 30_000), transfer('2026-02-15', 10_000, false),
    transfer('2026-03-02', 99_000),
  ], '2026-03-01')

  expect(result).toMatchObject({ saved: 30_000n, percent: 30, status: 'behind', monthly: 35_000n })
  expect(result.shortfall).toBeGreaterThan(0n)
  expect(result.estimate).toBeDefined()
  expect(result.history.map(row => row.delta)).toEqual([-10_000n, 30_000n])
})

it('caps progress and uses the remaining balance as the final suggested installment', () => {
  expect(goalProgress(goal, 110_000, [], '2026-05-02')).toMatchObject({ percent: 100, status: 'reached' })
  const result = goalProgress(goal, 51_500, [transfer('2026-04-30', 2_000, false)], '2026-05-02')
  expect(result).toMatchObject({ status: 'behind', monthly: 51_000n, shortfall: 50_500n })
  expect(result.estimate).toBeUndefined()
})

it('omits deadline-based guidance when there is no deadline', () => {
  const result = goalProgress({ ...goal, deadline: undefined }, 0, [], '2026-03-01')
  expect(result.status).toBe('active')
  expect(result.monthly).toBeUndefined()
})
