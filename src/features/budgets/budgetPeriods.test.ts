import type { Budget, Transaction } from '@/data/types'
import { budgetPeriod, measureBudget, previousPeriod } from './budgetPeriods'

const budget: Budget = {
  id: 'budget', name: 'Harian', amount: 100000, categoryIds: ['food'],
  period: 'monthly', startDay: 25, archived: false, createdAt: '2026-01-01T00:00:00.000Z',
}

test('monthly cycles cross years and include the last day before the next start', () => {
  const current = budgetPeriod(budget, '2027-01-02')
  expect(current).toEqual({ start: '2026-12-25', end: '2027-01-24' })
  expect(previousPeriod(budget, current)).toEqual({ start: '2026-11-25', end: '2026-12-24' })
  expect(budgetPeriod(budget, '2027-01-25')).toEqual({ start: '2027-01-25', end: '2027-02-24' })
})

test('weekly cycles cross leap days and respect the selected weekday', () => {
  const weekly = { ...budget, period: 'weekly' as const, startDay: 1 }
  expect(budgetPeriod(weekly, '2028-03-01')).toEqual({ start: '2028-02-28', end: '2028-03-05' })
})

test('custom date range includes both ends and counts all saved expenses in the range and selected categories', () => {
  const custom = { ...budget, period: 'custom' as const, startDate: '2026-12-03', endDate: '2026-12-10' }
  const items = [
    ['before', 'expense', '2026-12-02', 'food', 20000],
    ['start', 'expense', '2026-12-03', 'food', 60000],
    ['end', 'expense', '2026-12-10', 'food', 40000],
    ['other', 'expense', '2026-12-10', 'travel', 10000],
    ['transfer', 'transfer', '2026-12-10', 'food', 50000],
    ['income', 'income', '2026-12-10', 'food', 50000],
    ['after', 'expense', '2026-12-11', 'food', 50000],
  ].map(([id, type, date, categoryId, amount]) => ({ id, type, date, categoryId, amount, createdAt: date }) as Transaction)
  const period = budgetPeriod(custom, '2026-12-10')
  expect(previousPeriod(custom, period)).toBeNull()
  expect(measureBudget(custom, period, items, '2026-12-10')).toMatchObject({
    used: 100000n, remaining: 0n, daysLeft: 1, tone: 'warning',
    items: [expect.objectContaining({ id: 'end' }), expect.objectContaining({ id: 'start' })],
  })
  expect(measureBudget(custom, period, items, '2026-12-09')).toMatchObject({ used: 100000n, daysLeft: 2, tone: 'warning' })
  expect(measureBudget({ ...custom, amount: 125001 }, period, items, '2026-12-10').tone).toBe('good')
  expect(measureBudget({ ...custom, amount: 125000 }, period, items, '2026-12-10').tone).toBe('warning')
  expect(measureBudget({ ...custom, amount: 99999 }, period, items, '2026-12-10').tone).toBe('over')
})
