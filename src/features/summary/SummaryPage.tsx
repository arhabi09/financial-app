import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Scale, Wallet } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { getCategoryName } from '@/data/categoryName'
import { BudgetProgress } from '@/features/budgets/BudgetProgress'
import { budgetPeriod } from '@/features/budgets/budgetPeriods'
import { useBudgetData } from '@/features/budgets/useBudgetData'
import { TransactionLoadState } from '@/features/transactions/TransactionLoadState'
import { formatRupiah } from '@/lib/money'
import { useLocalToday } from '@/lib/useLocalToday'
import { CategoryBreakdown, MonthlyCashFlow } from './SummaryCharts'
import { calendarRange, stepMonth, summarize, type SummaryMode } from './summaryData'

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0 space-y-3 rounded-xl border bg-card p-4">
    <h2 className="text-lg font-semibold">{title}</h2>
    {children}
  </section>
}

export function SummaryPage() {
  const { t, i18n } = useTranslation()
  const { data, budgets, budgetFailed, retryBudgets, ledgerFailed, retryLedger } = useBudgetData()
  const today = useLocalToday()
  const [mode, setMode] = useState<SummaryMode>('month')
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
  const month = selectedMonth ?? today.slice(0, 7)
  const previous = stepMonth(month, mode, -1)
  const next = stepMonth(month, mode, 1)
  const range = calendarRange(month, mode)
  const locale = i18n.language === 'en' ? 'en-US' : 'id-ID'
  const longMonth = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' })
  const shortMonth = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  const periodLabel = mode === 'year' ? month.slice(0, 4) :
    new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${range.start}T00:00:00Z`))

  function changePeriod(target: string) {
    setSelectedMonth(target === today.slice(0, 7) ? null : target)
  }

  const result = data ? summarize(data.wallets, data.items, range) : null
  const activeBudgets = budgets?.filter(budget => {
    if (budget.archived) return false
    const cycle = budgetPeriod(budget, today)
    return today >= cycle.start && today <= cycle.end
  }) ?? []
  const dataCategories = new Map(data?.categories.map(category => [category.id, getCategoryName(category, t)]))
  const categorySpend = result?.categories.map(category => ({
    amount: category.amount,
    name: category.id ? dataCategories.get(category.id) ?? t('budget.missingCategory') : t('summary.uncategorized'),
  })) ?? []
  const chartMonths = result?.months.map((amounts, index) => {
    const date = new Date(Date.UTC(2024, index, 1))
    return { ...amounts, name: longMonth.format(date), short: shortMonth.format(date) }
  }) ?? []

  return <section className="space-y-5 p-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold">{t('page.summary')}</h1>
      <div className="inline-flex gap-1 rounded-lg bg-muted p-1" role="group" aria-label={t('summary.periodMode')}>
        {(['month', 'year'] as const).map(option => <button type="button" key={option} aria-pressed={mode === option}
          className="min-h-11 rounded-md px-4 text-sm font-medium aria-pressed:bg-background aria-pressed:shadow-sm"
          onClick={() => setMode(option)}>
          {t(`summary.${option}`)}
        </button>)}
      </div>
    </header>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-2">
      <Button type="button" variant="ghost" size="icon" className="size-11" disabled={previous === month}
        aria-label={t('budget.previous')} onClick={() => changePeriod(previous)}><ChevronLeft aria-hidden="true" /></Button>
      <h2 aria-live="polite" className="text-center font-semibold">{periodLabel}</h2>
      <Button type="button" variant="ghost" size="icon" className="size-11" disabled={next === month}
        aria-label={t('budget.next')} onClick={() => changePeriod(next)}><ChevronRight aria-hidden="true" /></Button>
    </div>
    {!data || !result || ledgerFailed ? <TransactionLoadState failed={ledgerFailed} retry={retryLedger} /> : <>
      <dl className="grid grid-cols-2 gap-3">
        {[
          { label: t('transactions.types.income'), value: result.income, icon: ArrowDownLeft, tone: 'text-teal-700 dark:text-teal-400' },
          { label: t('transactions.types.expense'), value: result.expenses, icon: ArrowUpRight, tone: 'text-amber-700 dark:text-amber-400' },
          { label: t('summary.net'), value: result.net, icon: Scale, tone: result.net < 0n ? 'text-rose-700 dark:text-rose-400' : 'text-foreground' },
          { label: t('summary.closingBalance'), value: result.closingBalance, icon: Wallet, tone: 'text-foreground' },
        ].map(({ label, value, icon: Icon, tone }) => <div key={label} className="min-w-0 rounded-xl border bg-card p-3 sm:p-4">
          <dt className="flex items-start gap-2 text-xs text-muted-foreground sm:text-sm">
            <Icon size={17} className={`shrink-0 ${tone}`} aria-hidden="true" />{label}
          </dt>
          <dd className={`mt-2 break-words text-base font-semibold tabular-nums sm:text-xl ${tone}`}>{formatRupiah(value)}</dd>
        </div>)}
      </dl>
      <div className={`grid items-start gap-4 ${mode === 'year' ? 'xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]' : 'lg:grid-cols-2'}`}>
        {mode === 'month' ? <>
          <Panel title={t('summary.spendingByCategory')}>
            <CategoryBreakdown categories={categorySpend} total={result.expenses} donut />
          </Panel>
          <Panel title={t('summary.activeBudgets')}>
            {!budgets || budgetFailed ? <TransactionLoadState failed={budgetFailed} retry={retryBudgets} /> : activeBudgets.length ? <ul className="space-y-3">
              {activeBudgets.map(budget => <li key={budget.id} className="rounded-lg border p-3">
                <Link to={`/budgets/${encodeURIComponent(budget.id)}`} className="inline-flex min-h-11 items-center break-words text-sm font-semibold hover:underline">
                  {budget.name}
                </Link>
                <BudgetProgress budget={budget} range={budgetPeriod(budget, today)} data={data} today={today} />
              </li>)}
            </ul> : <p className="text-sm text-muted-foreground">{t('summary.noCurrentBudget')}</p>}
          </Panel>
        </> : <>
          <Panel title={t('summary.cashFlow')}><MonthlyCashFlow months={chartMonths} /></Panel>
          <Panel title={t('summary.topCategories')}><CategoryBreakdown categories={categorySpend} total={result.expenses} donut={false} /></Panel>
        </>}
      </div>
    </>}
  </section>
}
