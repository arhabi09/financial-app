import type { Budget, IsoDate, Transaction } from '@/data/types'

interface DateRange {
  start: IsoDate
  end: IsoDate
}

const dayMs = 86_400_000
const parse = (date: IsoDate) => new Date(`${date}T00:00:00Z`)
const iso = (date: Date) => date.toISOString().slice(0, 10)

function shift(date: Date, days: number) {
  return new Date(date.getTime() + days * dayMs)
}

export function budgetPeriod(budget: Budget, reference: IsoDate): DateRange {
  if (budget.period === 'custom' && budget.startDate && budget.endDate) {
    return { start: budget.startDate, end: budget.endDate }
  }
  const day = parse(reference)
  if (budget.period === 'weekly') {
    const offset = (day.getUTCDay() - (budget.startDay ?? 0) + 7) % 7
    const start = shift(day, -offset)
    return { start: iso(start), end: iso(shift(start, 6)) }
  }
  const startDay = budget.startDay ?? 1
  const start = new Date(day)
  start.setUTCDate(startDay)
  if (day < start) start.setUTCMonth(start.getUTCMonth() - 1)
  const nextStart = new Date(start)
  nextStart.setUTCMonth(nextStart.getUTCMonth() + 1)
  return { start: iso(start), end: iso(shift(nextStart, -1)) }
}

export function previousPeriod(budget: Budget, range: DateRange): DateRange | null {
  return budget.period === 'custom' || range.start <= '0001-02-01'
    ? null : budgetPeriod(budget, iso(shift(parse(range.start), -1)))
}

export function nextPeriod(budget: Budget, range: DateRange, today: IsoDate): DateRange | null {
  return budget.period === 'custom' || range.end >= today
    ? null : budgetPeriod(budget, iso(shift(parse(range.end), 1)))
}

export function measureBudget(budget: Budget, range: DateRange, transactions: Transaction[], today: IsoDate) {
  const categories = new Set(budget.categoryIds)
  const items = transactions.filter(item =>
    item.type === 'expense' && !!item.categoryId && categories.has(item.categoryId)
    && item.date >= range.start && item.date <= range.end,
  ).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const used = items.reduce((sum, item) => sum + BigInt(item.amount), 0n)
  const total = BigInt(budget.amount)
  const remaining = total - used
  const tone: 'good' | 'warning' | 'over' = used > total ? 'over' : used * 5n >= total * 4n ? 'warning' : 'good'
  const percent = total === 0n ? (used > 0n ? 100 : 0) : Number(used * 100n / total)
  const daysLeft = today > range.end ? 0
    : (parse(range.end).getTime() - parse(today < range.start ? range.start : today).getTime()) / dayMs + 1
  return { items, used, remaining, tone, percent, daysLeft }
}
