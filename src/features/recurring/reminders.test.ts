import type { RecurringRule } from '@/data/types'
import { planReminders, readReminderSettings, writeReminderSettings } from './reminders'

const rule = (patch: Partial<RecurringRule> = {}): RecurringRule => ({
  id: 'kos', type: 'expense', amount: 1_500_000, walletId: 'bank', categoryId: 'default-bills', note: 'Sewa kos',
  frequency: 'monthly', interval: 1, startDate: '2026-10-05', mode: 'confirm', remindDaysBefore: 1,
  generatedCount: 0, paused: false, createdAt: 'x', updatedAt: 'x', ...patch,
})

test('plans reminders before each occurrence in the next 60 days at the chosen hour', () => {
  const now = new Date(2026, 11, 9, 10)
  const planned = planReminders([rule()], '2026-12-09', 8, now)
  expect(planned.map(item => [item.date, item.at.getDate(), item.at.getMonth() + 1, item.at.getHours()])).toEqual([
    ['2027-01-05', 4, 1, 8], ['2027-02-05', 4, 2, 8],
  ])
  expect(new Set(planned.map(item => item.id)).size).toBe(2)
})

test('keeps a reminder for today if its hour has not passed, and skips paused or silent rules', () => {
  const morning = new Date(2026, 11, 4, 6)
  expect(planReminders([rule()], '2026-12-04', 8, morning)[0]).toMatchObject({ date: '2026-12-05' })
  expect(planReminders([rule({ paused: true }), rule({ id: 'b', remindDaysBefore: undefined })], '2026-12-04', 8, morning)).toEqual([])
})

test('gives the same reminder the same id when planned again', () => {
  const now = new Date(2026, 11, 9, 10)
  expect(planReminders([rule()], '2026-12-09', 8, now)[0].id).toBe(planReminders([rule()], '2026-12-09', 20, now)[0].id)
})

test('remembers reminder settings on this device', () => {
  localStorage.clear()
  expect(readReminderSettings()).toEqual({ enabled: true, hour: 8 })
  writeReminderSettings({ enabled: false, hour: 19 })
  expect(readReminderSettings()).toEqual({ enabled: false, hour: 19 })
})
