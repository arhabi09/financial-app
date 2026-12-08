import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CloudOff, Scale } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getCategoryName } from '@/data/categoryName'
import { useStore } from '@/data/StoreProvider'
import type { RejectedLedgerChange } from '@/data/store'
import type { Transaction } from '@/data/types'
import { formatDate, localToday } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import { transactionSelectClass, transactionTypes } from './transactionFields'
import { TransactionLoadState } from './TransactionLoadState'
import { useTransactionData, type TransactionData } from './useTransactionData'

const appearance = {
  income: { icon: ArrowDownLeft, color: 'text-emerald-700 dark:text-emerald-400', sign: '+' },
  expense: { icon: ArrowUpRight, color: 'text-rose-700 dark:text-rose-400', sign: '−' },
  transfer: { icon: ArrowLeftRight, color: 'text-foreground', sign: '' },
}

function groupByDate(items: Transaction[]) {
  const result = new Map<string, Transaction[]>()
  const sorted = items.slice().sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  for (const item of sorted) {
    const day = result.get(item.date)
    if (day) day.push(item)
    else result.set(item.date, [item])
  }
  return [...result]
}

function RejectedChanges({ data }: { data: TransactionData }) {
  const store = useStore()
  const { t } = useTranslation()
  const [changes, setChanges] = useState<RejectedLedgerChange[]>([])
  useEffect(() => store.transactions.subscribeRejected(setChanges), [store])
  if (!changes.length) return null

  return <section className="space-y-3 rounded-xl border bg-card p-4">
    <h2 className="font-semibold">{t('transactions.rejectedTitle')}</h2>
    <p className="text-sm text-muted-foreground">{t('transactions.rejectedBody')}</p>
    <ul className="divide-y">
      {changes.map(recovery => {
        const item = recovery.change.put.find(record => !record.linkedTransferId)
        const id = item?.id ?? recovery.change.remove[0]
        const existing = data.items.some(record => record.id === id)
        const to = existing ? `/transactions/${encodeURIComponent(id)}/edit` : '/transactions/new'
        return <li key={recovery.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <p className="min-w-0 break-words text-sm">
            {item ? [t(`transactions.types.${item.type}`), item.date, formatRupiah(item.amount), item.note].filter(Boolean).join(' · ')
              : t('transactions.rejectedDelete')}
          </p>
          <div className="flex flex-wrap gap-2">
            {(item || existing) && <Button asChild size="sm" variant="outline" className="min-h-11">
              <Link to={to} state={{ recovery }}>{t('transactions.reopen')}</Link>
            </Button>}
            <Button type="button" size="sm" variant="ghost" className="min-h-11" onClick={() => store.transactions.dismissRejected(recovery.id)}>
              {t('manage.dismiss')}
            </Button>
          </div>
        </li>
      })}
    </ul>
  </section>
}

function TransactionList({ data }: { data: TransactionData }) {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const [month, setMonth] = useState<string>(() => location.state?.month ?? localToday().slice(0, 7))
  const [type, setType] = useState('')
  const [wallet, setWallet] = useState('')
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const query = search.trim().toLocaleLowerCase(i18n.language)
  const filtered = data.items.filter(item =>
    (!month || item.date.slice(0, 7) === month) &&
    (!type || (item.balanceAdjustment ? type === 'adjustment' : item.type === type)) &&
    (!wallet || item.walletId === wallet || item.toWalletId === wallet) &&
    (!category || item.categoryId === category) &&
    (!query || item.note.toLocaleLowerCase(i18n.language).includes(query)),
  )
  const wallets = new Map(data.wallets.map(item => [item.id, item.name]))
  const categories = new Map(data.categories.map(item => [item.id, getCategoryName(item, t)]))
  const lang = i18n.language === 'en' ? 'en' : 'id'

  return <div className="space-y-5">
    <RejectedChanges data={data} />
    <div className="grid grid-cols-2 gap-3 rounded-xl border bg-card p-4 lg:grid-cols-4">
      <div className="col-span-2 space-y-2 lg:col-span-4">
        <Label htmlFor="tx-search">{t('transactions.search')}</Label>
        <Input id="tx-search" type="search" className="h-11" value={search} onChange={event => setSearch(event.target.value)} />
      </div>
      <div className="min-w-0 space-y-2">
        <Label htmlFor="tx-month">{t('transactions.month')}</Label>
        <Input id="tx-month" type="month" className="h-11 px-2" value={month} onChange={event => setMonth(event.target.value)} />
        <button type="button" className="min-h-11 text-xs text-muted-foreground underline" onClick={() => setMonth('')}>{t('transactions.allMonths')}</button>
      </div>
      <div className="min-w-0 space-y-2">
        <Label htmlFor="tx-type-filter">{t('manage.type')}</Label>
        <select id="tx-type-filter" className={transactionSelectClass} value={type} onChange={event => setType(event.target.value)}>
          <option value="">{t('transactions.all')}</option>
          {[...transactionTypes, 'adjustment'].map(option => <option key={option} value={option}>{t(`transactions.types.${option}`)}</option>)}
        </select>
      </div>
      <div className="min-w-0 space-y-2">
        <Label htmlFor="tx-wallet-filter">{t('manage.title.wallets')}</Label>
        <select id="tx-wallet-filter" className={transactionSelectClass} value={wallet} onChange={event => setWallet(event.target.value)}>
          <option value="">{t('transactions.all')}</option>
          {data.wallets.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select>
      </div>
      <div className="min-w-0 space-y-2">
        <Label htmlFor="tx-category-filter">{t('manage.title.categories')}</Label>
        <select id="tx-category-filter" className={transactionSelectClass} value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">{t('transactions.all')}</option>
          {data.categories.map(option => <option key={option.id} value={option.id}>{categories.get(option.id)}</option>)}
        </select>
      </div>
    </div>
    {!filtered.length && <p className="rounded-xl border p-4 text-muted-foreground">{t('transactions.empty')}</p>}
    {groupByDate(filtered).map(([date, items]) => {
      const incoming = items.reduce((sum, item) => sum + (!item.balanceAdjustment && item.type === 'income' ? BigInt(item.amount) : 0n), 0n)
      const outgoing = items.reduce((sum, item) => sum + (!item.balanceAdjustment && item.type === 'expense' ? BigInt(item.amount) : 0n), 0n)
      return <section key={date} className="overflow-hidden rounded-xl border bg-card">
        <header className="flex flex-wrap items-baseline justify-between gap-2 bg-muted/40 px-4 py-3">
          <h2 className="text-sm font-semibold">{formatDate(date, lang, 'long')}</h2>
          <div className="flex flex-wrap gap-x-3 text-xs tabular-nums">
            <span className={appearance.income.color} aria-label={t('transactions.types.income')}>+{formatRupiah(incoming)}</span>
            <span className={appearance.expense.color} aria-label={t('transactions.types.expense')}>−{formatRupiah(outgoing)}</span>
          </div>
        </header>
        <ul className="divide-y">
          {items.map(item => {
            const { icon, sign, color } = appearance[item.type]
            const Icon = item.balanceAdjustment ? Scale : icon
            const source = wallets.get(item.walletId) ?? t('transactions.unknown')
            const target = wallets.get(item.toWalletId ?? '') ?? t('transactions.unknown')
            const label = item.linkedTransferId
              ? t('category.adminFee')
              : (item.categoryId && categories.get(item.categoryId)) || t(`transactions.types.${item.balanceAdjustment ? 'adjustment' : item.type}`)
            const pending = data.pendingIds.has(item.id)
            return <li key={item.id}>
              <Link to={`/transactions/${encodeURIComponent(item.linkedTransferId ?? item.id)}/edit`}
                className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-3 hover:bg-muted/60">
                <span className={`rounded-lg bg-muted p-2 ${color}`}><Icon size={18} aria-hidden="true" /></span>
                <div className="min-w-0 flex-1 basis-24">
                  <p className="break-words text-sm font-semibold">{label}</p>
                  <p className="break-words text-xs text-muted-foreground">{item.type === 'transfer' ? `${source} → ${target}` : source}</p>
                  {item.note && <p className="break-words text-xs text-muted-foreground">{item.note}</p>}
                </div>
                <span className={`flex items-center gap-2 text-sm font-semibold tabular-nums ${color}`}>
                  {pending && <CloudOff size={16} role="img" aria-label={t('transactions.pending')} />}
                  {sign}{formatRupiah(item.amount)}
                </span>
              </Link>
            </li>
          })}
        </ul>
      </section>
    })}
  </div>
}

export function TransactionsPage() {
  const { t } = useTranslation()
  const { data, failed, retry } = useTransactionData()
  return <section className="space-y-4 p-4">
    <h1 className="text-2xl font-semibold">{t('page.transactions')}</h1>
    {!data || failed ? <TransactionLoadState failed={failed} retry={retry} /> : <TransactionList data={data} />}
  </section>
}
