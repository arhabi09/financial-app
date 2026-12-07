import type { Transaction } from '@/data/types'

export function walletBalances(transactions: Transaction[], today: string): Map<string, number> {
  const balances = new Map<string, number>()

  function add(walletId: string, amount: number) {
    balances.set(walletId, (balances.get(walletId) ?? 0) + amount)
  }

  for (const { type, amount, walletId, toWalletId, date } of transactions) {
    if (date > today) continue
    add(walletId, type === 'income' ? amount : -amount)
    if (type === 'transfer' && toWalletId) add(toWalletId, amount)
  }

  return balances
}
