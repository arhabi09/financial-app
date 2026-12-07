import type { LedgerChange } from '@/data/store'
import type { Transaction, Wallet } from '@/data/types'

export const ADMIN_FEE_CATEGORY = 'default-adminFee'

function linkedIds(id: string, current: Transaction[]) {
  return current.filter((item) => item.linkedTransferId === id).map((item) => item.id)
}

export function transactionChange(item: Transaction, fee: number, current: Transaction[]): LedgerChange {
  const linked = linkedIds(item.id, current)
  if (item.type !== 'transfer' || fee === 0) return { put: [item], remove: linked }
  const existing = current.find((entry) => entry.id === linked[0])
  const entry: Transaction = {
    id: existing?.id ?? `fee-${item.id}`,
    type: 'expense',
    amount: fee,
    walletId: item.walletId,
    categoryId: ADMIN_FEE_CATEGORY,
    linkedTransferId: item.id,
    date: item.date,
    note: '',
    createdAt: existing?.createdAt ?? item.createdAt,
    updatedAt: item.updatedAt,
  }
  return { put: [item, entry], remove: linked.slice(1) }
}

export function removeTransaction(id: string, current: Transaction[]): LedgerChange {
  return { put: [], remove: [id, ...linkedIds(id, current)] }
}

function deltas(records: Transaction[], include: Set<string>) {
  const result = new Map<string, Map<string, bigint>>()
  function add(id: string, date: string, amount: bigint) {
    if (!include.has(id)) return
    const days = result.get(id) ?? new Map<string, bigint>()
    days.set(date, (days.get(date) ?? 0n) + amount)
    result.set(id, days)
  }
  for (const { amount, type, walletId, toWalletId, date } of records) {
    const value = BigInt(amount)
    add(walletId, date, type === 'income' ? value : -value)
    if (type === 'transfer' && toWalletId) add(toWalletId, date, value)
  }
  return result
}

export function checkBalances(wallets: Wallet[], current: Transaction[], change: LedgerChange) {
  const replacedIds = new Set([...change.remove, ...change.put.map((item) => item.id)])
  const affected = [...current.filter((item) => replacedIds.has(item.id)), ...change.put]
  const walletIds = new Set(affected.flatMap((item) => item.toWalletId ? [item.walletId, item.toWalletId] : [item.walletId]))
  const original = deltas(current, walletIds)
  const retained = deltas(current.filter((item) => !replacedIds.has(item.id)), walletIds)
  const revised = deltas(change.put, walletIds)

  for (const walletId of walletIds) {
    const wallet = wallets.find((entry) => entry.id === walletId)
    const originalDays = original.get(walletId)
    const keptDays = retained.get(walletId)
    const revisedDays = revised.get(walletId)
    let newBalance = BigInt(wallet?.initialBalance ?? 0)
    const days = new Set([...(originalDays?.keys() ?? []), ...(revisedDays?.keys() ?? [])])

    for (const date of [...days].sort()) {
      const available = newBalance + (keptDays?.get(date) ?? 0n)
      newBalance = available + (revisedDays?.get(date) ?? 0n)
      if (newBalance < 0n) return { walletId, date, available }
    }
  }
  return null
}
