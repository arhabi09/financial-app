import { ArrowLeft, ChevronLeft, ChevronRight, CloudOff, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { getCategoryName } from '@/data/categoryName'
import { useStore } from '@/data/StoreProvider'
import type { Budget } from '@/data/types'
import { TransactionLoadState } from '@/features/transactions/TransactionLoadState'
import { useTransactionData, type TransactionData } from '@/features/transactions/useTransactionData'
import { formatDate, localToday } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import { BudgetEditor } from './BudgetEditor'
import { budgetPeriod, measureBudget, nextPeriod, previousPeriod } from './budgetPeriods'

const barColors = { good: 'bg-emerald-600', warning: 'bg-amber-500', over: 'bg-red-600' }

function useBudgetToday() {
  const [today, setToday] = useState(localToday)
  useEffect(() => {
    let timer: number
    function refresh() {
      window.clearTimeout(timer)
      setToday(localToday())
      const midnight = new Date()
      midnight.setHours(24, 0, 0, 0)
      timer = window.setTimeout(refresh, midnight.getTime() - Date.now())
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return today
}

function useBudgetData() {
  const store = useStore()
  const transaction = useTransactionData()
  const [budgets, setBudgets] = useState<Budget[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => store.budgets.subscribe(setBudgets, () => setFailed(true)), [store, attempt])
  function retry() {
    setBudgets(null)
    setFailed(false)
    setAttempt(value => value + 1)
    transaction.retry()
  }
  return { budgets, data: transaction.data, failed: failed || transaction.failed, retry }
}

function BudgetProgress({ budget, range, data, today }: {
  budget: Budget
  range: ReturnType<typeof budgetPeriod>
  data: TransactionData
  today: string
}) {
  const { t, i18n } = useTranslation()
  const language = i18n.language === 'en' ? 'en' : 'id'
  const { used, remaining, daysLeft, tone, percent } = measureBudget(budget, range, data.items, today)
  const periodState = today < range.start ? 'upcoming' : today > range.end ? 'ended' : 'remainingDays'

  return <div className="space-y-3">
    <p className="text-sm text-muted-foreground">
      {formatDate(range.start, language, 'short')} – {formatDate(range.end, language, 'short')}
    </p>
    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
      <div>
        <dt className="text-muted-foreground">{t('budget.used')}</dt>
        <dd className="break-words font-semibold tabular-nums">{formatRupiah(used)}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">{t(remaining < 0n ? 'budget.exceeded' : 'budget.remaining')}</dt>
        <dd className="break-words font-semibold tabular-nums">{formatRupiah(remaining < 0n ? -remaining : remaining)}</dd>
      </div>
    </dl>
    <div role="progressbar" aria-label={t('budget.progress')} aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={Math.min(percent, 100)} aria-valuetext={`${percent}%`}
      className="h-2 overflow-hidden rounded-full bg-muted">
      <div className={`h-full rounded-full ${barColors[tone]}`} style={{ width: `${Math.min(percent, 100)}%` }} />
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <span>{t(`budget.${periodState}`, { count: daysLeft })}</span>
      <span className="tabular-nums">{percent}% · {formatRupiah(budget.amount)}</span>
    </div>
  </div>
}

function BudgetCards({ budgets, data }: { budgets: Budget[]; data: TransactionData }) {
  const { t } = useTranslation()
  const today = useBudgetToday()
  function cards(items: Budget[]) {
    return <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {items.map(budget => <li key={budget.id} className="min-w-0 rounded-xl border bg-card p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <Link to={`/budgets/${encodeURIComponent(budget.id)}`} className="inline-flex min-h-11 items-center break-words font-semibold hover:underline">
            {budget.name}
          </Link>
          <span className="text-sm text-muted-foreground">{t(`budget.cycles.${budget.period}`)}</span>
        </div>
        <BudgetProgress budget={budget} range={budgetPeriod(budget, today)} data={data} today={today} />
      </li>)}
    </ul>
  }

  const active = budgets.filter(budget => !budget.archived)
  const archived = budgets.filter(budget => budget.archived)
  return <>
    {active.length ? cards(active) : <p className="rounded-xl border p-4 text-muted-foreground">{t('budget.empty')}</p>}
    {archived.length > 0 && <section className="space-y-3">
      <h2 className="text-lg font-semibold">{t('manage.archived')}</h2>
      {cards(archived)}
    </section>}
  </>
}

export function BudgetsPage() {
  const { t } = useTranslation()
  const { budgets, data, failed, retry } = useBudgetData()
  const [editing, setEditing] = useState(false)
  return <section className="space-y-4 p-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold">{t('page.budgets')}</h1>
      <Button type="button" className="h-11" disabled={editing || failed || !budgets || !data} onClick={() => setEditing(true)}>
        <Plus aria-hidden="true" />{t('budget.add')}
      </Button>
    </header>
    {!budgets || !data || failed ? <TransactionLoadState failed={failed} retry={retry} /> : <>
      {editing && <BudgetEditor categories={data.categories} done={() => setEditing(false)} />}
      <BudgetCards budgets={budgets} data={data} />
    </>}
  </section>
}

function BudgetDetail({ budget, data }: { budget: Budget; data: TransactionData }) {
  const { t, i18n } = useTranslation()
  const store = useStore()
  const [reference, setReference] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const today = useBudgetToday()
  const range = budgetPeriod(budget, reference ?? today)
  const previous = previousPeriod(budget, range)
  const next = nextPeriod(budget, range, today)
  const { items } = measureBudget(budget, range, data.items, today)
  const categories = new Map(data.categories.map(category => [category.id, getCategoryName(category, t)]))
  const language = i18n.language === 'en' ? 'en' : 'id'

  async function toggleArchive() {
    setBusy(true)
    setError(false)
    try {
      await store.budgets.update(budget.id, { archived: !budget.archived })
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return <>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-semibold">{budget.name}</h1>
        <p className="text-sm text-muted-foreground">
          {t(`budget.cycles.${budget.period}`)}{budget.archived && ` · ${t('manage.archived')}`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11" disabled={editing || busy} onClick={() => setEditing(true)}>{t('manage.editAction')}</Button>
        <Button type="button" variant="ghost" className="h-11" disabled={editing || busy} onClick={() => void toggleArchive()}>
          {t(budget.archived ? 'manage.restore' : 'manage.archive')}
        </Button>
      </div>
    </header>
    {error && <p role="alert" className="text-sm text-destructive">{t('manage.writeFailed')}</p>}
    {editing && <BudgetEditor budget={budget} categories={data.categories} done={() => { setEditing(false); setReference(null) }} />}
    <div className="space-y-4 rounded-xl border bg-card p-4">
      {budget.period !== 'custom' && <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="outline" size="icon" className="size-11" disabled={!previous}
          aria-label={t('budget.previous')} onClick={() => previous && setReference(previous.start)}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <span className="text-sm font-medium">{t(next ? 'budget.history' : 'budget.current')}</span>
        <Button type="button" variant="outline" size="icon" className="size-11" disabled={!next}
          aria-label={t('budget.next')} onClick={() => next && setReference(next.start)}>
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>}
      {next && <p className="text-xs text-muted-foreground">{t('budget.historySettings')}</p>}
      <BudgetProgress budget={budget} range={range} data={data} today={today} />
      <ul className="flex flex-wrap gap-2">
        {budget.categoryIds.map(id => <li key={id} className="rounded-md bg-muted px-2 py-1 text-xs">{categories.get(id) ?? t('budget.missingCategory')}</li>)}
      </ul>
    </div>
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{t('budget.transactions')}</h2>
      {items.length ? <ul className="divide-y rounded-xl border bg-card">
        {items.map(item => <li key={item.id}>
          <Link to={`/transactions/${encodeURIComponent(item.linkedTransferId ?? item.id)}/edit`}
            className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-muted/60">
            <div className="min-w-0 flex-1 basis-24">
              <p className="break-words font-medium">{item.note || categories.get(item.categoryId ?? '') || t('budget.missingCategory')}</p>
              <p className="text-sm text-muted-foreground">{formatDate(item.date, language, 'short')}</p>
            </div>
            <span className="flex items-center gap-2 text-sm font-semibold tabular-nums">
              {data.pendingIds.has(item.id) && <CloudOff size={16} role="img" aria-label={t('transactions.pending')} />}
              {formatRupiah(item.amount)}
            </span>
          </Link>
        </li>)}
      </ul> : <p className="rounded-xl border p-4 text-muted-foreground">{t('budget.noTransactions')}</p>}
    </section>
  </>
}

export function BudgetDetailPage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const { budgets, data, failed, retry } = useBudgetData()
  const budget = budgets?.find(item => item.id === id)
  return <section className="mx-auto max-w-3xl space-y-4 p-4">
    <Link to="/budgets" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft size={16} aria-hidden="true" />{t('page.budgets')}
    </Link>
    {!budgets || !data || failed ? <TransactionLoadState failed={failed} retry={retry} /> :
      budget ? <BudgetDetail key={budget.id} budget={budget} data={data} /> :
        <p role="status" className="rounded-xl border p-4">{t('budget.missing')}</p>}
  </section>
}
