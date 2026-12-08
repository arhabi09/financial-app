import type { Transaction, Wallet } from '@/data/types'
import { calendarRange, summarize } from './summaryData'

function wallet(id: string, initialBalance: number, createdAt = '2026-01-01T00:00:00.000Z', archived = false): Wallet {
  return { id, initialBalance, createdAt, archived, name: id, icon: 'wallet', color: '#123456', type: 'cash' }
}

function tx(id: string, date: string, type: Transaction['type'], amount: number, fields: Partial<Transaction> = {}): Transaction {
  return { id, date, type, amount, walletId: 'cash', note: '', createdAt: date, updatedAt: date, ...fields }
}

test('calendar months have inclusive boundaries including leap day', () => {
  expect(calendarRange('2028-02', 'month')).toEqual({ start: '2028-02-01', end: '2028-02-29' })
  expect(calendarRange('2028-02', 'year')).toEqual({ start: '2028-01-01', end: '2028-12-31' })
})

test('period totals exclude transfers, include fees and calculate the closing balance across wallets', () => {
  const wallets = [wallet('cash', 100), wallet('bank', 0, undefined, true), wallet('new', 999, '2026-03-15T00:00:00.000Z')]
  const transactions = [
    tx('past', '2026-01-31', 'income', 200),
    tx('income', '2026-02-01', 'income', 100),
    tx('transfer', '2026-02-05', 'transfer', 50, { toWalletId: 'bank' }),
    tx('fee', '2026-02-05', 'expense', 5, { categoryId: 'fee', linkedTransferId: 'transfer' }),
    tx('food', '2026-02-28', 'expense', 30, { categoryId: 'food' }),
    tx('after', '2026-03-01', 'expense', 300, { categoryId: 'food' }),
  ]
  const result = summarize(wallets, transactions, calendarRange('2026-02', 'month'))
  expect(result).toMatchObject({ income: 100n, expenses: 35n, net: 65n, closingBalance: 365n })
  expect(result.categories).toEqual([{ id: 'food', amount: 30n }, { id: 'fee', amount: 5n }])
  expect(result.months[1]).toEqual({ income: 100n, expenses: 35n })
})

test('a backdated first entry makes the wallet opening balance effective for that date', () => {
  const wallets = [wallet('cash', 100, '2026-03-15')]
  const transactions = [tx('expense', '2026-02-28', 'expense', 10)]
  expect(summarize(wallets, transactions, calendarRange('2026-02', 'month')).closingBalance).toBe(90n)
  expect(summarize(wallets, transactions, calendarRange('2026-01', 'month')).closingBalance).toBe(0n)
})

test('wallet opening timestamps use Jakarta dates and legacy missing dates do not hide balances', () => {
  const dated = wallet('dated', 100000, '2026-12-31T18:30:00.000Z')
  const legacy = { ...wallet('legacy', 25000), createdAt: undefined } as unknown as Wallet
  const badDate = wallet('bad', 5000, 'unknown')
  expect(summarize([dated, legacy, badDate], [], calendarRange('2026-12', 'month')).closingBalance).toBe(30000n)
  expect(summarize([dated, legacy, badDate], [], calendarRange('2027-01', 'month')).closingBalance).toBe(130000n)
})

test('balance adjustments affect closing balance but stay out of income, expenses and spending categories', () => {
  const result = summarize([wallet('cash', 100)], [
    tx('salary', '2026-02-01', 'income', 50),
    tx('increase', '2026-02-02', 'income', 20, { balanceAdjustment: true }),
    tx('decrease', '2026-02-03', 'expense', 5, { balanceAdjustment: true }),
  ], calendarRange('2026-02', 'month'))
  expect(result).toMatchObject({ income: 50n, expenses: 0n, net: 50n, closingBalance: 165n, categories: [] })
  expect(result.months[1]).toEqual({ income: 50n, expenses: 0n })
})
