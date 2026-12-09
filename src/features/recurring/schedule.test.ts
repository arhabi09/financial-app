import type { RecurringRule } from '@/data/types'
import { dueId, MAX_CATCH_UP, nextOccurrence, occurrence, occurrencesBetween, planRecurring, transactionFor } from './schedule'

const rule = (patch: Partial<RecurringRule> = {}): RecurringRule => ({
  id: 'r1', type: 'expense', amount: 1_500_000, walletId: 'bank', categoryId: 'default-bills', note: 'Sewa kos',
  frequency: 'monthly', interval: 1, startDate: '2026-01-31', mode: 'confirm', generatedCount: 0, paused: false,
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...patch,
})

test('moves a monthly date past the end of a short month to its last day, then back', () => {
  const dates = [0, 1, 2, 3].map(index => occurrence(rule(), index))
  expect(dates).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
  expect(occurrence(rule({ startDate: '2028-01-31' }), 1)).toBe('2028-02-29')
})

test('steps daily, weekly and yearly series by their interval', () => {
  expect(occurrence(rule({ frequency: 'daily', interval: 3, startDate: '2026-12-30' }), 1)).toBe('2027-01-02')
  expect(occurrence(rule({ frequency: 'weekly', interval: 2, startDate: '2026-12-07' }), 2)).toBe('2027-01-04')
  expect(occurrence(rule({ frequency: 'yearly', startDate: '2028-02-29' }), 1)).toBe('2029-02-28')
  expect(occurrence(rule({ interval: 3, startDate: '2026-11-15' }), 1)).toBe('2027-02-15')
})

test('lists only occurrences after the last check and stops at the end date or count', () => {
  const monthly = rule({ startDate: '2026-01-05' })
  expect(occurrencesBetween(monthly, '2026-03-05', '2026-06-04').map(entry => entry.date)).toEqual(['2026-04-05', '2026-05-05'])
  expect(occurrencesBetween({ ...monthly, endDate: '2026-02-10' }, undefined, '2026-12-31').map(entry => entry.date))
    .toEqual(['2026-01-05', '2026-02-05'])
  expect(occurrencesBetween({ ...monthly, maxCount: 3 }, undefined, '2026-12-31').map(entry => entry.index)).toEqual([0, 1, 2])
})

test('finds the next occurrence on or after a day', () => {
  expect(nextOccurrence(rule({ startDate: '2026-01-05' }), '2026-12-05')).toBe('2026-12-05')
  expect(nextOccurrence(rule({ startDate: '2026-01-05' }), '2026-12-06')).toBe('2027-01-05')
  expect(nextOccurrence(rule({ startDate: '2026-01-05', maxCount: 2 }), '2026-03-01')).toBeUndefined()
})

test('catches up at most a year of missed months and remembers where it stopped', () => {
  const plan = planRecurring(rule({ startDate: '2024-01-05', checkedThrough: '2024-01-05', generatedCount: 1 }), '2026-12-09')
  expect(plan.dates).toHaveLength(MAX_CATCH_UP)
  expect(plan.dates.at(-1)).toBe('2026-12-05')
  expect(plan).toMatchObject({ checkedThrough: '2026-12-09', generatedCount: 36 })
  expect(planRecurring(rule({ startDate: '2026-12-20' }), '2026-12-09')).toEqual({ dates: [], checkedThrough: '2026-12-09', generatedCount: 0 })
})

test('walks a long daily series quickly', () => {
  const daily = rule({ frequency: 'daily', startDate: '2000-01-01', checkedThrough: '2026-12-07' })
  expect(occurrencesBetween(daily, daily.checkedThrough, '2026-12-09').map(entry => entry.date)).toEqual(['2026-12-08', '2026-12-09'])
})

test('turns an occurrence into a transaction with a stable id', () => {
  const transfer = rule({ type: 'transfer', categoryId: undefined, toWalletId: 'savings', note: 'Tabungan' })
  expect(transactionFor(transfer, { id: dueId('r1', '2026-12-05'), date: '2026-12-05' }, 'now')).toEqual({
    id: 'rec-r1-2026-12-05', type: 'transfer', amount: 1_500_000, walletId: 'bank', toWalletId: 'savings',
    date: '2026-12-05', note: 'Tabungan', recurringId: 'r1', createdAt: 'now', updatedAt: 'now',
  })
})
