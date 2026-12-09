import { CalendarDays, ChevronLeft, ChevronRight, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { KantongBrand } from '@/app/KantongBrand'
import { Button } from '@/components/ui/button'
import { getCategoryName } from '@/data/categoryName'
import { BudgetMeter } from '@/features/budgets/BudgetMeter'
import { budgetPeriod, measureBudget } from '@/features/budgets/budgetPeriods'
import { useBudgetData } from '@/features/budgets/useBudgetData'
import { TransactionLoadState } from '@/features/transactions/TransactionLoadState'
import { formatDate } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import { useLocalToday } from '@/lib/useLocalToday'
import { CategoryBreakdown, MonthlyCashFlow } from './SummaryCharts'
import { SummaryMetricCard } from './SummaryMetricCard'
import { calendarRange, stepMonth, summarize, summaryPeriod, summaryPeriodQuery, type SummaryMode } from './summaryData'

export function SummaryPage() {
  const { t, i18n } = useTranslation()
  const { data, budgets, budgetFailed, retryBudgets, ledgerFailed, retryLedger } = useBudgetData()
  const today = useLocalToday()
  const [search, setSearch] = useSearchParams()
  const { month, mode } = summaryPeriod(search, today)
  const range = calendarRange(month, mode)
  const previous = stepMonth(month, mode, -1)
  const next = stepMonth(month, mode, 1)
  const lang = i18n.language === 'en' ? 'en' : 'id'
  const locale = lang === 'en' ? 'en-US' : 'id-ID'
  const longMonth = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' })
  const shortMonth = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  const periodLabel = mode === 'year' ? month.slice(0, 4) :
    new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${range.start}T00:00:00Z`))

  function changePeriod(target: string, nextMode: SummaryMode = mode) {
    setSearch(summaryPeriodQuery(target, nextMode), { replace: true })
  }

  const result = data ? summarize(data.wallets, data.items, range) : null
  const activeBudgets = budgets?.filter(budget => {
    if (budget.archived) return false
    const cycle = budgetPeriod(budget, today)
    return today >= cycle.start && today <= cycle.end
  }) ?? []
  const dataCategories = new Map(data?.categories.map(category => [category.id, getCategoryName(category, t)]))
  const categorySpend = result?.categories.slice(0, 5).map(category => ({
    amount: category.amount,
    name: category.id ? dataCategories.get(category.id) ?? t('budget.missingCategory') : t('summary.uncategorized'),
  })) ?? []
  const chartMonths = result?.months.map((amounts, index) => {
    const date = new Date(Date.UTC(2024, index, 1))
    return { ...amounts, name: longMonth.format(date), short: shortMonth.format(date) }
  }) ?? []
  const periodQuery = summaryPeriodQuery(month, mode)

  return <section className="space-y-4 p-5">
    <header className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <span className="md:hidden"><KantongBrand /></span>
        <Link to="/family" className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-lg border bg-card px-2.5 text-xs font-semibold hover:bg-accent">
          <UserRound size={15} aria-hidden="true" />{t('summary.personal')}<ChevronRight size={14} aria-hidden="true" />
        </Link>
      </div>
      <div>
        <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight md:text-4xl">{t('page.summary')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('summary.subtitle')}</p>
      </div>
    </header>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="inline-flex min-h-11 items-center rounded-lg border bg-card">
        <Button type="button" variant="ghost" className="size-11 px-0" aria-label={t('budget.previous')} disabled={previous === month} onClick={() => changePeriod(previous)}><ChevronLeft aria-hidden="true" /></Button>
        <span aria-live="polite" className="inline-flex items-center gap-1.5 text-xs font-semibold sm:text-sm">
          <CalendarDays className="hidden size-4 sm:block" aria-hidden="true" />{periodLabel}
        </span>
        <Button type="button" variant="ghost" className="size-11 px-0" aria-label={t('budget.next')} disabled={next === month} onClick={() => changePeriod(next)}><ChevronRight aria-hidden="true" /></Button>
      </div>
      <div className="inline-flex gap-1 rounded-xl bg-muted p-1" role="group" aria-label={t('summary.periodMode')}>
        {(['month', 'year'] as const).map(option => <button type="button" key={option} aria-pressed={mode === option}
          className="min-h-11 rounded-lg px-3 text-xs font-semibold text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary-ink sm:px-5 sm:text-sm"
          onClick={() => changePeriod(month, option)}>{t(`summary.${option}`)}</button>)}
      </div>
    </div>
    {!data || !result || ledgerFailed ? <TransactionLoadState failed={ledgerFailed} retry={retryLedger} /> : <>
      <div className="grid gap-2.5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <SummaryMetricCard metric="balance" label={t('summary.closingBalance')} amount={result.closingBalance} to={`/summary/balance?${periodQuery}`}>
          {t('summary.asOf', { date: formatDate(range.end, lang, 'long') })}
        </SummaryMetricCard>
        <div className="grid grid-cols-2 gap-2.5">
          <SummaryMetricCard metric="income" label={t('transactions.types.income')} amount={result.income} to={`/summary/income?${periodQuery}`} />
          <SummaryMetricCard metric="expense" label={t('transactions.types.expense')} amount={result.expenses} to={`/summary/expense?${periodQuery}`} />
        </div>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {mode === 'month' ? <>
          <section className="min-w-0 space-y-2">
            <h2 className="text-lg font-bold tracking-tight">{t('summary.spendingByCategory')}</h2>
            <CategoryBreakdown categories={categorySpend} total={result.expenses} />
          </section>
          <section className="min-w-0 space-y-2">
            <header className="flex flex-wrap items-center justify-between gap-1">
              <h2 className="text-lg font-bold tracking-tight">{t('summary.activeBudgets')}</h2>
              <Link to="/budgets" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary-ink hover:underline">
                {t('summary.viewAll')}<ChevronRight size={16} aria-hidden="true" />
              </Link>
            </header>
            {!budgets || budgetFailed ? <TransactionLoadState failed={budgetFailed} retry={retryBudgets} /> : activeBudgets.length ? <ul className="space-y-2">
              {activeBudgets.map(budget => {
                const { remaining, percent, tone } = measureBudget(budget, budgetPeriod(budget, today), data.items, today)
                return <li key={budget.id} className="rounded-2xl border bg-card px-3.5 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-x-2">
                    <Link to={`/budgets/${encodeURIComponent(budget.id)}`} className="inline-flex min-h-11 items-center break-words text-sm font-semibold hover:underline">
                      {budget.name}
                    </Link>
                    <span className={`text-xs tabular-nums ${remaining < 0n ? 'text-destructive' : 'text-expense-ink'}`}>
                      {t(remaining < 0n ? 'budget.exceeded' : 'budget.remaining')} {formatRupiah(remaining < 0n ? -remaining : remaining)}
                    </span>
                  </div>
                  <BudgetMeter percent={percent} tone={tone} />
                </li>
              })}
            </ul> : <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">{t('summary.noCurrentBudget')}</p>}
          </section>
        </> : <>
          <section className="min-w-0 space-y-3 rounded-2xl border bg-card p-4">
            <h2 className="text-lg font-bold tracking-tight">{t('summary.cashFlow')}</h2>
            <MonthlyCashFlow months={chartMonths} />
          </section>
          <section className="min-w-0 space-y-2">
            <h2 className="text-lg font-bold tracking-tight">{t('summary.topCategories')}</h2>
            <CategoryBreakdown categories={categorySpend} total={result.expenses} />
          </section>
        </>}
      </div>
    </>}
  </section>
}
