import type { SavingsGoal, Transaction } from '@/data/types'
import { walletBalances } from '@/features/manage/walletBalance'
import { addDays, occurrence } from '@/features/recurring/schedule'

const dayMs = 86_400_000

function daysBetween(start: string, end: string) {
  return Math.round((Date.parse(end) - Date.parse(start)) / dayMs)
}

function monthFrom(date: string, offset: number) {
  return occurrence({ frequency: 'monthly', interval: 1, startDate: date }, offset)
}

function monthsUntil(start: string, end: string) {
  const whole = (Number(end.slice(0, 4)) - Number(start.slice(0, 4))) * 12
    + Number(end.slice(5, 7)) - Number(start.slice(5, 7))
  return Math.max(1, whole + Number(monthFrom(start, whole) < end))
}

function roundUp(value: bigint, divisor: bigint) {
  return (value + divisor - 1n) / divisor
}

export function measureGoal(goal: SavingsGoal, saved: bigint, today: string) {
  const amount = BigInt(goal.amount)
  const remaining = saved < amount ? amount - saved : 0n
  const percent = saved >= amount ? 100 : saved <= 0n ? 0 : Number(saved * 100n / amount)
  const duration = goal.deadline ? daysBetween(goal.startDate, goal.deadline) : 0
  const elapsed = goal.deadline && today >= goal.deadline ? Math.max(1, duration)
    : Math.max(0, daysBetween(goal.startDate, today))
  const expected = roundUp(amount * BigInt(elapsed), BigInt(Math.max(1, duration)))
  const shortfall = goal.deadline && expected > saved ? expected - saved : 0n
  const monthly = goal.deadline && remaining > 0n
    ? 1000n * roundUp(remaining, BigInt(monthsUntil(today, goal.deadline)) * 1000n)
    : undefined
  const status = goal.completedAt ? 'completed'
    : remaining === 0n ? 'reached'
      : !goal.deadline ? 'active'
        : shortfall > 0n ? 'behind' : 'onTrack'
  return { saved, percent, remaining, monthly, shortfall, status }
}

export function goalProgress(goal: SavingsGoal, openingBalance: number, items: Transaction[], today: string) {
  const saved = BigInt(openingBalance) + (walletBalances(items, today).get(goal.walletId) ?? 0n)
  const progress = measureGoal(goal, saved, today)
  const cutoff = monthFrom(today, -3)
  const history = items.flatMap(item => {
    if (item.type !== 'transfer' || item.date > today) return []
    if (item.toWalletId === goal.walletId) return [{ item, delta: BigInt(item.amount) }]
    if (item.walletId === goal.walletId) return [{ item, delta: -BigInt(item.amount) }]
    return []
  }).sort((a, b) => b.item.date.localeCompare(a.item.date) || b.item.createdAt.localeCompare(a.item.createdAt))
  const net = history.reduce((sum, row) => row.item.date > cutoff ? sum + row.delta : sum, 0n)
  const projectedDays = progress.remaining > 0n && net > 0n
    ? roundUp(progress.remaining * BigInt(daysBetween(cutoff, today)), net)
    : undefined
  const estimate = projectedDays !== undefined && projectedDays <= BigInt(daysBetween(today, '9999-12-31'))
    ? addDays(today, Number(projectedDays))
    : undefined
  return { ...progress, estimate, history }
}

export function suggestedDepositDate(today: string, salaryDate?: string) {
  if (!salaryDate) return today
  const offset = (Number(today.slice(0, 4)) - Number(salaryDate.slice(0, 4))) * 12
    + Number(today.slice(5, 7)) - Number(salaryDate.slice(5, 7))
  const thisMonth = monthFrom(salaryDate, offset)
  return thisMonth >= today ? thisMonth : monthFrom(salaryDate, offset + 1)
}
