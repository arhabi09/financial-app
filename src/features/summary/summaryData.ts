import type { Transaction, Wallet } from '@/data/types'
import { walletBalances } from '@/features/manage/walletBalance'

export type SummaryMode = 'month' | 'year'

interface PeriodRange {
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
  const months = Array.from({ length: 12 }, () => ({ income: 0n, expenses: 0n }))
  let income = 0n
  let expenses = 0n

  function observeWallet(id: string, date: string) {
    const opening = openingDates.get(id)
    if (openingDates.has(id) && (!opening || date < opening)) openingDates.set(id, date)
  }

  for (const item of transactions) {
    observeWallet(item.walletId, item.date)
    if (item.type === 'transfer' && item.toWalletId) observeWallet(item.toWalletId, item.date)
    if (item.date < range.start || item.date > range.end || item.type === 'transfer' || item.balanceAdjustment) continue

    const month = months[Number(item.date.slice(5, 7)) - 1]
    const amount = BigInt(item.amount)
    if (item.type === 'income') {
      income += amount
      month.income += amount
    } else {
      expenses += amount
      month.expenses += amount
      const id = item.categoryId ?? null
      allocation.set(id, (allocation.get(id) ?? 0n) + amount)
    }
  }

  const balances = walletBalances(transactions, range.end)
  const closingBalance = wallets.reduce((sum, wallet) => {
    const opening = openingDates.get(wallet.id)
    // With no creation date or transaction history, retain the recorded opening balance.
    if (opening && opening > range.end) return sum
    return sum + BigInt(wallet.initialBalance) + (balances.get(wallet.id) ?? 0n)
  }, 0n)

  const categories = [...allocation].map(([id, amount]) => ({ id, amount }))
    .sort((a, b) => a.amount === b.amount ? 0 : a.amount > b.amount ? -1 : 1)

  return { income, expenses, net: income - expenses, closingBalance, categories, months }
}
