import type { Transaction } from '@/data/types'

export function walletBalances(transactions: Transaction[], today: string): Map<string, bigint> {
  const balances = new Map<string, bigint>()

  function add(walletId: string, amount: bigint) {
    balances.set(walletId, (balances.get(walletId) ?? 0n) + amount)
  }

  for (const { type, amount, walletId, toWalletId, date } of transactions) {
    if (date > today) continue
    add(walletId, type === 'income' ? BigInt(amount) : -BigInt(amount))
    if (type === 'transfer' && toWalletId) add(toWalletId, BigInt(amount))
  }

  return balances
}
