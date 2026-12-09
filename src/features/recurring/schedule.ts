import type { IsoDate, RecurringDue, RecurringRule, Transaction } from '@/data/types'

/** Occurrences generated for one rule in a single run; older missed ones are dropped. */
export const MAX_CATCH_UP = 12

type Schedule = Pick<RecurringRule, 'frequency' | 'interval' | 'startDate' | 'endDate' | 'maxCount'>

function parts(date: IsoDate) {
  const [year, month, day] = date.split('-').map(Number)
  return { year, month, day }
}

function format(year: number, month: number, day: number): IsoDate {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const { year, month, day } = parts(date)
  const moved = new Date(Date.UTC(year, month - 1, day + days))
  return format(moved.getUTCFullYear(), moved.getUTCMonth() + 1, moved.getUTCDate())
}

function addMonths(date: IsoDate, months: number): IsoDate {
  const { year, month, day } = parts(date)
  const index = year * 12 + (month - 1) + months
  const nextYear = Math.floor(index / 12)
  const nextMonth = index % 12 + 1
  return format(nextYear, nextMonth, Math.min(day, daysInMonth(nextYear, nextMonth)))
}

/** The `index`-th occurrence, counting the start date as 0. */
export function occurrence(rule: Schedule, index: number): IsoDate {
  const step = Math.max(1, Math.floor(rule.interval)) * index
  switch (rule.frequency) {
    case 'daily': return addDays(rule.startDate, step)
    case 'weekly': return addDays(rule.startDate, 7 * step)
    case 'monthly': return addMonths(rule.startDate, step)
    case 'yearly': return addMonths(rule.startDate, 12 * step)
  }
}

function lastIndex(rule: Schedule) {
  return rule.maxCount === undefined ? Infinity : rule.maxCount - 1
}

/** Occurrences after `after` up to and including `through`, with their position in the series. */
export function occurrencesBetween(rule: Schedule, after: IsoDate | undefined, through: IsoDate) {
  const result: { date: IsoDate; index: number }[] = []
  const last = lastIndex(rule)
  // Skip whole periods before `after` instead of walking a long daily series one step at a time.
  let index = 0
  if (after && after >= rule.startDate) {
    const days = (Date.parse(after) - Date.parse(rule.startDate)) / 864e5
    const perStep = { daily: 1, weekly: 7, monthly: 31, yearly: 366 }[rule.frequency] * Math.max(1, rule.interval)
    index = Math.max(0, Math.floor(days / perStep) - 1)
  }
  for (; index <= last; index++) {
    const date = occurrence(rule, index)
    if (date > through || (rule.endDate && date > rule.endDate)) break
    if (!after || date > after) result.push({ date, index })
  }
  return result
}

/** The first occurrence on or after `from`, if the series has not ended. */
export function nextOccurrence(rule: Schedule, from: IsoDate): IsoDate | undefined {
  const [next] = occurrencesBetween(rule, addDays(from, -1), '9999-12-31').slice(0, 1)
  return next?.date
}

/** Occurrences a run on `today` should generate, and the rule's progress afterwards. */
export function planRecurring(rule: RecurringRule, today: IsoDate) {
  const found = occurrencesBetween(rule, rule.checkedThrough, today)
  const last = found.at(-1)
  return {
    dates: found.slice(-MAX_CATCH_UP).map(entry => entry.date),
    checkedThrough: today,
    generatedCount: last ? last.index + 1 : rule.generatedCount,
  }
}

export function dueId(ruleId: string, date: IsoDate) {
  return `rec-${ruleId}-${date}`
}

export function dueFor(rule: RecurringRule, date: IsoDate, createdAt: string): RecurringDue {
  return { id: dueId(rule.id, date), ruleId: rule.id, date, createdAt }
}

/** The transaction an occurrence becomes, using the rule's current template. */
export function transactionFor(rule: RecurringRule, due: Pick<RecurringDue, 'id' | 'date'>, timestamp: string): Transaction {
  return {
    id: due.id,
    type: rule.type,
    amount: rule.amount,
    walletId: rule.walletId,
    ...(rule.type === 'transfer' ? { toWalletId: rule.toWalletId } : { categoryId: rule.categoryId }),
    date: due.date,
    note: rule.note,
    recurringId: rule.id,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
}
