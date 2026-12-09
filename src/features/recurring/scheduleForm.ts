import type { RecurringFrequency, RecurringMode, RecurringRule, Transaction } from '@/data/types'

export const FREQUENCIES: RecurringFrequency[] = ['daily', 'weekly', 'monthly', 'yearly']
export const REMINDER_OPTIONS = ['none', '0', '1', '3'] as const
export type Reminder = typeof REMINDER_OPTIONS[number]

export function reminderValue(reminder: Reminder) {
  return reminder === 'none' ? undefined : Number(reminder)
}

/** A rule for a transaction the user just saved, which counts as its first occurrence. */
export function ruleFromTransaction(
  item: Transaction,
  schedule: { frequency: RecurringFrequency; interval: number; mode: RecurringMode; reminder: Reminder },
  id: string,
): RecurringRule {
  const now = new Date().toISOString()
  const rule: RecurringRule = {
    id, type: item.type, amount: item.amount, walletId: item.walletId,
    ...(item.type === 'transfer' ? { toWalletId: item.toWalletId } : { categoryId: item.categoryId }),
    note: item.note, frequency: schedule.frequency, interval: schedule.interval, startDate: item.date,
    mode: schedule.mode, remindDaysBefore: reminderValue(schedule.reminder),
    checkedThrough: item.date, generatedCount: 1, paused: false, createdAt: now, updatedAt: now,
  }
  // Firestore rejects fields set to undefined.
  return Object.fromEntries(Object.entries(rule).filter(([, value]) => value !== undefined)) as unknown as RecurringRule
}
