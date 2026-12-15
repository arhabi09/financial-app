import { ArrowLeft, CalendarDays, Check, ChevronLeft, ChevronRight, CloudOff, Info, PieChart, Plus, Tag } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useMatch, useParams, useSearchParams } from 'react-router'
import { useEditorNavigation } from '@/app/useEditorNavigation'
import { Button } from '@/components/ui/button'
import { getCategoryName } from '@/data/categoryName'
import { useStore } from '@/data/StoreProvider'
import type { Budget, Category } from '@/data/types'
import { GoalsPage } from '@/features/goals/GoalsPage'
import { TransactionLoadState } from '@/features/transactions/TransactionLoadState'
import type { TransactionData } from '@/features/transactions/useTransactionData'
import type { Language } from '@/i18n'
import { formatDate } from '@/lib/date'
import { entryIcons } from '@/lib/entryIcons'
import { formatRupiah } from '@/lib/money'
import { useLocalToday } from '@/lib/useLocalToday'
import { BudgetEditor } from './BudgetEditor'
import { BudgetMeter } from './BudgetMeter'
import { budgetPeriod, measureBudget, nextPeriod, previousPeriod } from './budgetPeriods'
import { budgetTones } from './budgetTones'
import { useBudgetData } from './useBudgetData'

const titleClass = 'break-words text-3xl font-bold tracking-tight'

function useBudgetDateFormats() {
  const { i18n } = useTranslation()
  const language: Language = i18n.language.startsWith('en') ? 'en' : 'id'
  const locale = language === 'en' ? 'en-US' : 'id-ID'
  const month = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const range = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  return { language, month, range }
}

function CategoryBadge({ category, className }: { category?: Category; className: string }) {
  const Icon = (category && entryIcons[category.icon as keyof typeof entryIcons]) || Tag
  return <span className={`grid size-10 shrink-0 place-items-center rounded-2xl ${className}`}>
    <Icon className="size-[1.125rem]" aria-hidden="true" />
  </span>
}

function BudgetCards({ budgets, data, today }: { budgets: Budget[]; data: TransactionData; today: string }) {
  const { t } = useTranslation()
  const { range: dateFormat } = useBudgetDateFormats()

  return <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
    {budgets.map(budget => {
      const range = budgetPeriod(budget, today)
      const { used, remaining, tone, percent } = measureBudget(budget, range, data.items, today)
      const category = data.categories.find(item => item.id === budget.categoryIds[0])
      const colors = budgetTones[tone]
      return <li key={budget.id} className="relative min-w-0 space-y-2.5 rounded-2xl border bg-card p-3.5 transition-colors hover:border-primary/50 focus-within:ring-2 focus-within:ring-ring">
        <div className="flex items-center gap-2.5">
          <CategoryBadge category={category} className={colors.chip} />
          <div className="min-w-0 flex-1">
            <Link to={`/budgets/${encodeURIComponent(budget.id)}`}
              className="block break-words text-sm font-bold after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">
              {budget.name}
            </Link>
            <p className="text-xs text-muted-foreground">{dateFormat.formatRange(new Date(range.start), new Date(range.end))}</p>
          </div>
          <span className={`max-w-[40%] rounded-lg px-2 py-1 text-center text-xs font-semibold ${colors.chip}`}>
            {t(`budget.status.${tone}`)}
          </span>
        </div>
        <BudgetMeter percent={percent} tone={tone} />
        <dl className="grid grid-cols-2 items-center gap-2 tabular-nums">
          <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{t('budget.used')}</dt>
            <dd className="wrap-anywhere text-sm font-medium">{formatRupiah(used)}</dd>
            <dd className="wrap-anywhere text-xs text-muted-foreground">{t('budget.ofLimit', { amount: formatRupiah(budget.amount) })}</dd>
          </div>
          <div className="min-w-0 text-end">
            <dt className="text-xs text-muted-foreground">{t(remaining < 0n ? 'budget.exceeded' : 'budget.remaining')}</dt>
            <dd className={`wrap-anywhere text-sm font-medium ${colors.ink}`}>{formatRupiah(remaining)}</dd>
          </div>
        </dl>
      </li>
    })}
  </ul>
}

export function BudgetsPage() {
  const { t } = useTranslation()
  const [search] = useSearchParams()
  const creating = Boolean(useMatch('/budgets/new'))
  const goals = !creating && search.get('tab') === 'goals'
  const className = 'grid min-h-11 place-items-center rounded-lg px-2 text-sm font-semibold text-muted-foreground aria-[current=page]:bg-card aria-[current=page]:text-primary-ink'
  return <>
    {!creating && <nav aria-label={t('goals.navigation')} className="mx-5 mt-4 grid max-w-sm grid-cols-2 gap-1 rounded-xl bg-muted p-1">
      <Link className={className} to="/budgets" aria-current={!goals ? 'page' : undefined}>{t('page.budgets')}</Link>
      <Link className={className} to="/budgets?tab=goals" aria-current={goals ? 'page' : undefined}>{t('goals.tab')}</Link>
    </nav>}
    {goals ? <GoalsPage /> : <BudgetList creating={creating} />}
  </>
}

function BudgetList({ creating }: { creating: boolean }) {
  const { t } = useTranslation()
  const { budgets, data, failed, retry } = useBudgetData()
  const { open, close } = useEditorNavigation('/budgets', creating)
  const [createdId, setCreatedId] = useState<string | null>(null)
  const today = useLocalToday()
  const { month } = useBudgetDateFormats()
  const active = budgets?.filter(budget => !budget.archived) ?? []
  const archived = budgets?.filter(budget => budget.archived) ?? []
  const ready = budgets && data && !failed
  const empty = ready && active.length === 0
  const created = active.find(budget => budget.id === createdId)

  if (creating) return <section className="mx-auto max-w-2xl px-5 py-4">
    {!ready ? <TransactionLoadState failed={failed} retry={retry} /> : <BudgetEditor categories={data.categories} done={budget => {
      setCreatedId(budget?.id ?? null)
      close()
    }} />}
  </section>

  return <section className={`flex flex-col gap-3 px-5 py-4 ${empty && !archived.length ? 'min-h-[calc(100dvh-8.75rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] md:min-h-[calc(100dvh-7.25rem)]' : ''}`}>
    <header>
      <h1 className={titleClass}>{t('page.budgets')}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t('budget.subtitle')}</p>
    </header>
    {!ready ? <TransactionLoadState failed={failed} retry={retry} /> : <>
      {created && <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-income-soft text-income-ink"><Check size={19} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-bold">{t('budget.created')}</p>
          <p className="break-words text-xs text-muted-foreground">{created.name}</p>
        </div>
        <span className="font-semibold tabular-nums">{formatRupiah(created.amount)}</span>
      </div>}
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
        <span className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border bg-card px-2.5">
          <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />
          {month.format(new Date(today))}
        </span>
        <p className="ml-auto text-muted-foreground">{t('budget.activeCount', { count: active.length })}</p>
        {!empty && <Button type="button" className="min-h-11 min-w-11 rounded-xl"
          aria-label={t('budget.add')} title={t('budget.add')} onClick={() => open('/budgets/new')}>
          <Plus aria-hidden="true" /><span className="hidden sm:inline">{t('budget.add')}</span>
        </Button>}
      </div>
      {empty ? <>
        <div className="px-3 pt-8 pb-4 text-center">
          <span className="mx-auto mb-3 grid size-[4.5rem] place-items-center rounded-2xl bg-lavender-soft text-lavender-ink">
            <PieChart className="size-6" aria-hidden="true" />
          </span>
          <h2 className="text-2xl font-bold tracking-tight">{t('budget.emptyTitle')}</h2>
          <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">{t('budget.emptyHint')}</p>
        </div>
        <Button type="button" className="mx-auto mt-auto h-[3.25rem] w-full max-w-sm rounded-2xl font-semibold" onClick={() => open('/budgets/new')}>
          {t('budget.add')}<Plus aria-hidden="true" />
        </Button>
      </> : <BudgetCards budgets={active} data={data} today={today} />}
      {archived.length > 0 && <section className="space-y-3 pt-1">
        <h2 className="text-lg font-bold">{t('manage.archived')}</h2>
        <BudgetCards budgets={archived} data={data} today={today} />
      </section>}
    </>}
  </section>
}

function BudgetDetail({ budget, data }: { budget: Budget; data: TransactionData }) {
  const { t } = useTranslation()
  const { language, range: dateFormat } = useBudgetDateFormats()
  const store = useStore()
  const [reference, setReference] = useState<string | null>(null)
  const editing = Boolean(useMatch('/budgets/:id/edit'))
  const detail = '/budgets/' + encodeURIComponent(budget.id)
  const { open, close } = useEditorNavigation(detail, editing)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const today = useLocalToday()
  const range = budgetPeriod(budget, reference ?? today)
  const previous = previousPeriod(budget, range)
  const next = nextPeriod(budget, range, today)
  const { items, used, remaining, daysLeft, tone, percent } = measureBudget(budget, range, data.items, today)
  const categories = new Map(data.categories.map(category => [category.id, category]))
  const wallets = new Map(data.wallets.map(wallet => [wallet.id, wallet.name]))
  const periodState = today < range.start ? 'upcoming' : today > range.end ? 'ended' : 'remainingDays'
  const colors = budgetTones[tone]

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

  if (editing) return <>
    <button type="button" onClick={close} className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft size={18} aria-hidden="true" />{budget.name}
    </button>
    <BudgetEditor budget={budget} categories={data.categories} done={close} />
  </>

  return <>
    <header>
      <h1 className={titleClass}>{budget.name}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {t(`budget.cycles.${budget.period}`)} · {dateFormat.formatRange(new Date(range.start), new Date(range.end))}
        {budget.archived && ` · ${t('manage.archived')}`}
      </p>
    </header>
    <section className={`space-y-3 rounded-2xl p-5 ${colors.panel}`} aria-label={t('budget.progress')}>
      <span className={`inline-block rounded-lg px-2.5 py-1 text-xs font-bold uppercase ${colors.chip}`}>{t(`budget.status.${tone}`)}</span>
      <dl className="space-y-2">
        <dt className="text-sm font-semibold text-muted-foreground">{t(remaining < 0n ? 'budget.exceeded' : 'budget.remaining')}</dt>
        <dd className="wrap-anywhere text-4xl font-medium tracking-tight tabular-nums">{formatRupiah(remaining)}</dd>
      </dl>
      <BudgetMeter percent={percent} tone={tone} />
      <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs tabular-nums">
        <span>{t('budget.usedAmount', { amount: formatRupiah(used) })}</span>
        <span className="text-muted-foreground">{t('budget.ofLimit', { amount: formatRupiah(budget.amount) })}</span>
      </div>
    </section>
    <p className={`flex items-center gap-2.5 rounded-xl px-3.5 py-3 text-sm ${colors.chip}`}>
      <Info className="size-5 shrink-0" aria-hidden="true" />
      {t(`budget.${periodState}`, { count: daysLeft })}
    </p>
    {budget.period !== 'custom' && <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="outline" size="icon" className="size-11 rounded-xl" disabled={!previous}
          aria-label={t('budget.previous')} onClick={() => previous && setReference(previous.start)}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <span className="text-center text-sm font-semibold">{t(next ? 'budget.history' : 'budget.current')}</span>
        <Button type="button" variant="outline" size="icon" className="size-11 rounded-xl" disabled={!next}
          aria-label={t('budget.next')} onClick={() => next && setReference(next.start)}>
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      {next && <p className="text-xs text-muted-foreground">{t('budget.historySettings')}</p>}
    </div>}
    <section className="space-y-2">
      <h2 className="text-lg font-bold">{t('budget.transactions')}</h2>
      {items.length ? <ul className="divide-y rounded-2xl border bg-card px-3">
        {items.map(item => {
          const category = categories.get(item.categoryId ?? '')
          const date = formatDate(item.date, language, 'short')
          const wallet = wallets.get(item.walletId)
          return <li key={item.id}>
            <Link state={{ from: true }} to={`/transactions/${encodeURIComponent(item.linkedTransferId ?? item.id)}/edit`}
              className="flex min-h-[3.625rem] flex-wrap items-center gap-2.5 rounded-lg py-2 hover:bg-muted/60 focus-visible:outline-2">
              <CategoryBadge category={category} className="bg-lavender-soft text-lavender-ink" />
              <div className="min-w-0 flex-1 basis-20">
                <p className="wrap-anywhere text-sm font-semibold">{item.note || (category ? getCategoryName(category, t) : t('budget.missingCategory'))}</p>
                <p className="wrap-anywhere text-xs text-muted-foreground">{date}{wallet && ` · ${wallet}`}</p>
              </div>
              <span className="flex items-center gap-1.5 text-sm font-medium tabular-nums">
                {data.pendingIds.has(item.id) && <CloudOff size={16} role="img" aria-label={t('transactions.pending')} />}
                {formatRupiah(-item.amount)}
              </span>
            </Link>
          </li>
        })}
      </ul> : <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">{t('budget.noTransactions')}</p>}
    </section>
    <div className="space-y-3 rounded-2xl border bg-card p-3.5">
      <ul className="flex flex-wrap gap-2" aria-label={t('budget.categories')}>
        {budget.categoryIds.map(id => {
          const category = categories.get(id)
          return <li key={id} className="wrap-anywhere rounded-lg bg-muted px-2 py-1 text-xs">
            {category ? getCategoryName(category, t) : t('budget.missingCategory')}
          </li>
        })}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11 rounded-xl" disabled={busy} onClick={() => open(detail + '/edit')}>{t('manage.editAction')}</Button>
        <Button type="button" variant="ghost" className="h-11 rounded-xl" disabled={busy} onClick={() => void toggleArchive()}>
          {t(budget.archived ? 'manage.restore' : 'manage.archive')}
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{t('manage.writeFailed')}</p>}
    </div>
  </>
}

export function BudgetDetailPage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const editing = Boolean(useMatch('/budgets/:id/edit'))
  const { budgets, data, failed, retry } = useBudgetData()
  const budget = budgets?.find(item => item.id === id)
  return <section className="mx-auto max-w-2xl space-y-4 px-5 py-4">
    {!editing && <Link to="/budgets" className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm text-muted-foreground hover:text-foreground focus-visible:outline-2">
      <ArrowLeft className="size-5 text-foreground" aria-hidden="true" />{t('page.budgets')}
    </Link>}
    {!budgets || !data || failed ? <TransactionLoadState failed={failed} retry={retry} /> :
      budget ? <BudgetDetail key={budget.id} budget={budget} data={data} /> :
        <p role="status" className="rounded-2xl border bg-card p-4">{t('budget.missing')}</p>}
  </section>
}
