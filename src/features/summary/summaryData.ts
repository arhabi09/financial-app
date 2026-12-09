import type { Transaction, Wallet } from '@/data/types'
import { walletBalances } from '@/features/manage/walletBalance'

export type SummaryMode = 'month' | 'year'

export interface PeriodRange {
  start: string
  end: string
}

export function calendarRange(month: string, mode: SummaryMode): PeriodRange {
  const year = month.slice(0, 4)
  if (mode === 'year') return { start: `${year}-01-01`, end: `${year}-12-31` }
  const date = new Date(`${month}-01T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + 1, 0)
  return { start: `${month}-01`, end: `${month}-${date.getUTCDate()}` }
}

export function summaryPeriod(params: URLSearchParams, today: string) {
  const selected = params.get('period') ?? ''
  const month = /^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$/.test(selected) ? selected : today.slice(0, 7)
  const mode: SummaryMode = params.get('mode') === 'year' ? 'year' : 'month'
  return { month, mode }
}

export function summaryPeriodQuery(month: string, mode: SummaryMode) {
  return new URLSearchParams({ period: month, mode }).toString()
}

export function stepMonth(month: string, mode: SummaryMode, step: -1 | 1): string {
  const date = new Date(`${month}-01T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + step * (mode === 'month' ? 1 : 12))
  return date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999
    ? month
    : date.toISOString().slice(0, 7)
}

const walletDateFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
})

function walletOpeningDate(createdAt: unknown): string | undefined {
  if (typeof createdAt !== 'string') return undefined
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(createdAt)
  const timestampWithZone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(createdAt)
  if (!dateOnly && !timestampWithZone) return undefined
  const parsed = new Date(createdAt)
  if (Number.isNaN(parsed.getTime())) return undefined
  if (dateOnly) return parsed.toISOString().slice(0, 10) === createdAt ? createdAt : undefined
  const parts = new Map(walletDateFormat.formatToParts(parsed).map(part => [part.type, part.value]))
  return `${parts.get('year')!.padStart(4, '0')}-${parts.get('month')}-${parts.get('day')}`
}

export function summarize(wallets: Wallet[], transactions: Transaction[], range: PeriodRange) {
  const openingDates = new Map(wallets.map(wallet => [wallet.id, walletOpeningDate(wallet.createdAt)]))
  const allocation = new Map<string | null, bigint>()
  const incomeAllocation = new Map<string | null, bigint>()
  const months = Array.from({ length: 12 }, () => ({ income: 0n, expenses: 0n }))
  let income = 0n
  let expenses = 0n
  let adjustments = 0n

  function observeWallet(id: string, date: string) {
    const opening = openingDates.get(id)
    if (openingDates.has(id) && (!opening || date < opening)) openingDates.set(id, date)
  }

  for (const item of transactions) {
    observeWallet(item.walletId, item.date)
    if (item.type === 'transfer' && item.toWalletId) observeWallet(item.toWalletId, item.date)
    if (item.date < range.start || item.date > range.end || item.type === 'transfer') continue

    const amount = BigInt(item.amount)
    if (item.balanceAdjustment) {
      adjustments += item.type === 'income' ? amount : -amount
      continue
    }
    const month = months[Number(item.date.slice(5, 7)) - 1]
    const category = item.categoryId ?? null
    if (item.type === 'income') {
      income += amount
      month.income += amount
      incomeAllocation.set(category, (incomeAllocation.get(category) ?? 0n) + amount)
    } else {
      expenses += amount
      month.expenses += amount
      allocation.set(category, (allocation.get(category) ?? 0n) + amount)
    }
  }

  const balances = walletBalances(transactions, range.end)
  const periodStart = new Date(`${range.start}T00:00:00Z`)
  periodStart.setUTCDate(periodStart.getUTCDate() - 1)
  const previousBalances = walletBalances(transactions, periodStart.toISOString().slice(0, 10))
  let openingBalance = 0n
  let newWalletBalances = 0n
  let closingBalance = 0n
  const walletTotals: { wallet: Wallet; amount: bigint }[] = []
  for (const wallet of wallets) {
    const opening = openingDates.get(wallet.id)
    // With no creation date or transaction history, retain the recorded opening balance.
    if (opening && opening > range.end) continue
    const initial = BigInt(wallet.initialBalance)
    if (opening && opening >= range.start) newWalletBalances += initial
    else openingBalance += initial + (previousBalances.get(wallet.id) ?? 0n)
    const amount = initial + (balances.get(wallet.id) ?? 0n)
    closingBalance += amount
    walletTotals.push({ wallet, amount })
  }

  function sortCategories(values: Map<string | null, bigint>) {
    return [...values].map(([id, amount]) => ({ id, amount }))
      .sort((a, b) => a.amount === b.amount ? 0 : a.amount > b.amount ? -1 : 1)
  }

  return {
    income, expenses, net: income - expenses, closingBalance, openingBalance, newWalletBalances, adjustments, walletTotals,
    categories: sortCategories(allocation), incomeCategories: sortCategories(incomeAllocation), months,
  }
}
