import { KantongMark } from '@/app/KantongBrand'
import { useTransactionSession } from './transactionSession'
import { TransactionActions } from './TransactionActions'
import { EntryPicker } from '@/features/manage/EntryPicker'
import { walletBalances } from '@/features/manage/walletBalance'
import { useLocalToday } from '@/lib/useLocalToday'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Check, ChevronDown, CloudOff, List, Plus, Scale, Search, Tag } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getCategoryName } from '@/data/categoryName'
import { useStore } from '@/data/StoreProvider'
import type { RejectedLedgerChange } from '@/data/store'
import type { Transaction } from '@/data/types'
import { entryIcons } from '@/lib/entryIcons'
import { formatDate, localToday } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import { DueList } from '@/features/recurring/DueList'
import { transactionTypes } from './transactionFields'
import { TransactionLoadState } from './TransactionLoadState'
import { useTransactionData, type TransactionData } from './useTransactionData'

const appearance = {
  income: { icon: ArrowDownLeft, tile: 'bg-income-soft text-income-ink', color: 'text-income-ink', sign: '+' },
  expense: { icon: ArrowUpRight, tile: 'bg-lavender-soft text-lavender-ink', color: 'text-foreground', sign: '−' },
  transfer: { icon: ArrowLeftRight, tile: 'bg-primary-soft text-primary-ink', color: 'text-foreground', sign: '' },
}

const filterClass = 'h-11 w-full min-w-0 rounded-[0.75rem] border border-border bg-card pl-2 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-auto sm:max-w-full sm:pl-2.5'
const filterSelectClass = `${filterClass} appearance-none truncate pr-5 sm:pr-7`
const filterChevronClass = 'pointer-events-none absolute right-1.5 top-4 text-muted-foreground sm:right-2.5'

function monthValue(value: unknown): value is string {
  return typeof value === 'string' && /^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$/.test(value)
}

function listDefaults(search: string, stateMonth: unknown) {
  const query = new URLSearchParams(search)
  const type = query.get('type')
  const month = query.get('month')
  const year = query.get('year')
  const validYear = year && /^(?!0000)[0-9]{4}$/.test(year) ? year : ''
  const period = monthValue(month) ? month
    : validYear || (monthValue(stateMonth) ? stateMonth : localToday().slice(0, 7))
  return { period, type: type === 'income' || type === 'expense' ? type : '' }
}

function calendarDate(value: string) {
  return new Date(value + 'T12:00:00Z')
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

  return <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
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
              <Link to={to} state={{ recovery, from: '/transactions' }}>{t('transactions.reopen')}</Link>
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
  const defaults = listDefaults(location.search, location.state?.month)
  const { history } = useTransactionSession()
  const [snapshot] = useState(() => history.get(location.key))
  const [imported, setImported] = useState<Set<string> | null>(() => snapshot ? snapshot.imported :
    location.state?.importIds ? new Set(location.state.importIds) : null)
  const [period, setPeriod] = useState(snapshot?.period ?? (imported ? '' : defaults.period))
  const [type, setType] = useState<string>(snapshot?.type ?? defaults.type)
  const [wallet, setWallet] = useState(snapshot?.wallet ?? '')
  const [category, setCategory] = useState(snapshot?.category ?? '')
  const [search, setSearch] = useState(snapshot?.search ?? '')
  const today = useLocalToday()
  const balances = useMemo(() => walletBalances(data.items, today), [data.items, today])
  const [showSaved, setShowSaved] = useState(() => Date.now() - location.state?.savedAt < 4500)
  useEffect(() => {
    if (!showSaved) return
    const timer = window.setTimeout(() => setShowSaved(false), Math.max(0, location.state.savedAt + 4500 - Date.now()))
    return () => window.clearTimeout(timer)
  }, [showSaved, location.state])

  useLayoutEffect(() => {
    const root = document.scrollingElement ?? document.documentElement
    root.scrollTop = snapshot?.scroll ?? 0
    return () => { root.scrollTop = 0 }
  }, [snapshot])
  useLayoutEffect(() => {
    const root = document.scrollingElement ?? document.documentElement
    const key = location.key
    function remember() {
      history.set(key, { scroll: root.scrollTop, search, wallet, category, type, period, imported })
      if (history.size > 20) history.delete(history.keys().next().value!)
    }
    remember()
    window.addEventListener('scroll', remember, { passive: true })
    return () => window.removeEventListener('scroll', remember)
  }, [history, location.key, search, wallet, category, type, period, imported])

  function reset() {
    setSearch('')
    setWallet('')
    setType('')
    setCategory('')
    setPeriod(today.slice(0, 7))
    setImported(null)
  }
  const query = search.trim().toLocaleLowerCase(i18n.language)
  const filtered = data.items.filter(item =>
    (!imported || imported.has(item.id)) &&
    (!period || item.date.startsWith(period)) &&
    (!type || (item.balanceAdjustment ? type === 'adjustment' : item.type === type)) &&
    (!wallet || item.walletId === wallet || item.toWalletId === wallet) &&
    (!category || item.categoryId === category) &&
    (!query || item.note.toLocaleLowerCase(i18n.language).includes(query)),
  )
  const wallets = new Map(data.wallets.map(item => [item.id, item.name]))
  const categories = new Map(data.categories.map(item => [item.id, item]))
  const lang = i18n.language === 'en' ? 'en' : 'id'

  const periodLabel = period.length === 4 ? period
    : period ? new Intl.DateTimeFormat(i18n.language, {
      month: 'short', year: 'numeric', timeZone: 'UTC',
    }).format(calendarDate(period + '-01')) : t('transactions.allMonths')
  const dateHeading = new Intl.DateTimeFormat(i18n.language, {
    weekday: 'long', day: 'numeric', month: 'long',
    year: period ? undefined : 'numeric', timeZone: 'UTC',
  })
  const saved = data.items.find(item => item.id === location.state?.savedId)

  return <div className="space-y-5">
    {imported && <div role="status" className="flex items-center justify-between rounded-xl bg-income-soft p-3 text-sm">
      {t('import.saved',{count:imported.size})}
      <Button variant="ghost" onClick={()=>setImported(null)}>{t('bank.all')}</Button>
    </div>}
    {showSaved && saved && <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-income-soft text-income-ink">
        <Check size={20} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{t('transactions.saved')}</p>
        <p className="text-xs text-muted-foreground">
          {wallets.get(saved.walletId)} · {t(`transactions.types.${saved.type}`)} · {formatDate(saved.date, lang, 'long')}
        </p>
        {data.pendingIds.has(saved.id) && <p className="text-xs text-muted-foreground">{t('transactions.pending')}</p>}
      </div>
      <p className={`font-semibold tabular-nums ${appearance[saved.type].color}`}>{appearance[saved.type].sign}{formatRupiah(saved.amount)}</p>
      <Link className="text-sm font-semibold text-primary-ink underline" state={{ from: '/transactions' }} to={`/transactions/${encodeURIComponent(saved.id)}/edit`}>{t('quick.edit')}</Link>
    </div>}
    <RejectedChanges data={data} />
    <DueList data={data} />
    <div className="space-y-4">
      <div className="relative">
        <Label htmlFor="tx-search" className="sr-only">{t('transactions.search')}</Label>
        <Search size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input id="tx-search" type="search" className="h-12 rounded-[0.875rem] border-transparent bg-muted pl-11 shadow-none dark:bg-muted"
          placeholder={t('transactions.search')} value={search} onChange={event => setSearch(event.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-1.5 min-[380px]:grid-cols-[1.05fr_0.95fr_1.05fr_1fr] sm:flex sm:flex-wrap sm:gap-2">
        <details className="group relative min-w-0">
          <summary className={`${filterClass} flex cursor-pointer list-none items-center justify-between gap-0.5 pr-1.5 sm:gap-1.5 sm:pr-2.5 [&::-webkit-details-marker]:hidden`}>
            <span className="sr-only">{t(period.length === 4 ? 'summary.year' : 'transactions.month')} </span>
            <span className="min-w-0 truncate">{periodLabel}</span>
            <ChevronDown size={12} className="shrink-0 text-muted-foreground group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="absolute z-10 mt-2 w-52 space-y-2 rounded-2xl border border-border bg-popover p-3 shadow-md">
            <Label htmlFor="tx-month">{t('transactions.month')}</Label>
            <Input id="tx-month" type="month" className="h-11 rounded-xl" value={period.length === 7 ? period : ''}
              onChange={event => setPeriod(event.target.value)} />
            <button type="button" className="min-h-11 text-xs font-semibold text-primary-ink underline" onClick={event => {
              setPeriod('')
              const details = event.currentTarget.closest('details')
              details?.querySelector('summary')?.focus()
              details?.removeAttribute('open')
            }}>{t('transactions.allMonths')}</button>
          </div>
        </details>
        <EntryPicker compact label={t('manage.title.wallets')} hint={t('manage.title.wallets')} resetLabel={t('ux.allWallets')}
          wallets={data.wallets} balances={balances} value={wallet} onChange={setWallet} />
        <div className="relative min-w-0 max-w-full">
          <Label htmlFor="tx-type-filter" className="sr-only">{t('manage.type')}</Label>
          <select id="tx-type-filter" className={filterSelectClass} value={type} onChange={event => setType(event.target.value)}>
            <option value="">{t('manage.type')}</option>
            {[...transactionTypes, 'adjustment'].map(option => <option key={option} value={option}>{t(`transactions.types.${option}`)}</option>)}
          </select>
          <ChevronDown size={12} className={filterChevronClass} aria-hidden="true" />
        </div>
        <EntryPicker compact label={t('manage.title.categories')} hint={t('manage.title.categories')} resetLabel={t('ux.allCategories')}
          categories={data.categories} value={category} onChange={setCategory} />
      </div>
      {(search || wallet || category || type || period !== today.slice(0, 7) || imported) &&
        <button type="button" className="min-h-11 text-sm font-semibold text-primary-ink" onClick={reset}>{t('ux.reset')}</button>}
    </div>
    {!filtered.length && <div className="flex flex-col items-center px-4 py-10 text-center">
      <span className="mb-4 grid size-[4.5rem] place-items-center rounded-2xl bg-lavender-soft text-lavender-ink">
        <List size={22} aria-hidden="true" />
      </span>
      <h2 className="text-xl font-bold tracking-tight">{t(data.items.length ? 'transactions.empty' : 'transactions.emptyTitle')}</h2>
    </div>}
    {groupByDate(filtered).map(([date, items]) => {
      const incoming = items.reduce((sum, item) => sum + (!item.balanceAdjustment && item.type === 'income' ? BigInt(item.amount) : 0n), 0n)
      const outgoing = items.reduce((sum, item) => sum + (!item.balanceAdjustment && item.type === 'expense' ? BigInt(item.amount) : 0n), 0n)
      return <section key={date} className="space-y-1.5">
        <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{dateHeading.format(calendarDate(date))}</h2>
          <div className="flex flex-wrap gap-x-3 text-xs tabular-nums">
            {incoming > 0n && <span className="text-income-ink" aria-label={t('transactions.types.income')}>+{formatRupiah(incoming)}</span>}
            {outgoing > 0n && <span className="text-expense-ink" aria-label={t('transactions.types.expense')}>−{formatRupiah(outgoing)}</span>}
          </div>
        </header>
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {items.map(item => {
            const { icon, sign, color } = appearance[item.type]
            const entryCategory = item.categoryId ? categories.get(item.categoryId) : undefined
            const tile = entryCategory?.nameKey === 'category.shopping'
              ? 'bg-expense-soft text-expense-ink' : appearance[item.type].tile
            const categoryIcon = entryCategory && entryIcons[entryCategory.icon as keyof typeof entryIcons]
            const Icon = item.balanceAdjustment ? Scale : categoryIcon || (item.linkedTransferId ? Tag : icon)
            const source = wallets.get(item.walletId) ?? t('transactions.unknown')
            const target = wallets.get(item.toWalletId ?? '') ?? t('transactions.unknown')
            const typeName = t(`transactions.types.${item.balanceAdjustment ? 'adjustment' : item.type}`)
            const label = item.linkedTransferId ? t('category.adminFee')
              : entryCategory ? getCategoryName(entryCategory, t) : typeName
            const pending = data.pendingIds.has(item.id)
            return <TransactionActions key={item.id} item={item} data={data}>
              <Link state={{ from: '/transactions' }} to={`/transactions/${encodeURIComponent(item.linkedTransferId ?? item.id)}/edit`}
                className="flex min-h-14 min-w-0 flex-1 flex-wrap items-center gap-2.5 px-3 py-2.5 outline-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
                <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tile}`}><Icon size={18} aria-hidden="true" /></span>
                <div className="min-w-0 flex-1 basis-24">
                  <p className="wrap-break-word text-sm font-bold">{item.balanceAdjustment ? label : item.note || label}</p>
                  <p className="wrap-break-word text-xs text-muted-foreground">
                    {item.balanceAdjustment ? source : `${typeName} · ${item.type === 'transfer' ? `${source} → ${target}` : source}`}
                    {item.note && label !== typeName && label !== item.note ? ` · ${label}` : ''}
                    {item.balanceAdjustment && item.note ? ` · ${item.note}` : ''}
                  </p>
                </div>
                <span className={`ml-auto flex max-w-full items-center gap-1 text-right text-sm font-medium tabular-nums ${color}`}>
                  {pending && <CloudOff size={15} className="shrink-0" role="img" aria-label={t('transactions.pending')} />}
                  {sign}{formatRupiah(item.amount)}
                </span>
              </Link>
            </TransactionActions>
          })}
        </ul>
      </section>
    })}
  </div>
}

export function TransactionsPage() {
  const { t } = useTranslation()
  const { data, failed, retry } = useTransactionData()
  const { key } = useLocation()
  return <section className="space-y-5 px-5 pt-5 pb-24 md:px-6">
    <header className="flex items-start justify-between gap-3">
      <div className="space-y-1.5">
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight">{t('page.transactions')}</h1>
        <p className="text-sm text-muted-foreground">{t('transactions.historyDescription')}</p>
      </div>
      <KantongMark className="md:hidden" />
    </header>
    {!data || failed ? <TransactionLoadState failed={failed} retry={retry} /> : <TransactionList key={key} data={data} />}
    <Link to="/transactions/new" state={{ from: '/transactions' }} aria-label={t('nav.add')} title={t('nav.add')}
      className="fixed right-[max(1rem,calc(50%-13rem))] bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-20 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary active:scale-95 md:right-8 md:bottom-8">
      <Plus className="size-7" aria-hidden="true" />
    </Link>
  </section>
}
