import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { TransactionType } from '@/data/types'
import { walletBalances } from '@/features/manage/walletBalance'
import { formatRupiah, readWholeRupiah } from '@/lib/money'
import type { TransactionData } from './useTransactionData'

export function BalancePreview({ data, id, type, date, wallet, target, amount, fee }: {
  data: TransactionData; id?: string; type: TransactionType; date: string
  wallet: string; target: string; amount: string; fee: string
}) {
  const { t } = useTranslation()
  const balances = useMemo(() => walletBalances(id
    ? data.items.filter(row => row.id !== id && row.linkedTransferId !== id)
    : data.items, date), [data.items, id, date])
  const value = readWholeRupiah(amount)
  const cost = type === 'transfer' ? readWholeRupiah(fee) : 0
  if (!wallet || !date || value <= 0 || !Number.isSafeInteger(value) || !Number.isSafeInteger(cost)) return null
  function line(key: string, delta: bigint) {
    const entry = data.wallets.find(w => w.id === key)
    if (!entry) return null
    const result = BigInt(entry.initialBalance) + (balances.get(key) ?? 0n) + delta
    return <div className="flex flex-wrap justify-between gap-1">
      <span className="wrap-anywhere">{entry.name}</span>
      <strong className={result < 0n ? 'text-destructive' : 'tabular-nums'}>{formatRupiah(result)}</strong>
    </div>
  }
  return <div className="space-y-1 rounded-xl bg-muted px-3 py-2 text-sm">
    <p className="text-xs text-muted-foreground">{t('ux.projected')}</p>
    {line(wallet, type === 'income' ? BigInt(value) : -BigInt(value) - BigInt(cost))}
    {type === 'transfer' && target && line(target, BigInt(value))}
  </div>
}
