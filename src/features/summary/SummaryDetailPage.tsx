import { ArrowLeft, List, Wallet } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { getCategoryName } from '@/data/categoryName'
import { TransactionLoadState } from '@/features/transactions/TransactionLoadState'
import { useTransactionData, type TransactionData } from '@/features/transactions/useTransactionData'
import { formatDate } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import { useLocalToday } from '@/lib/useLocalToday'
import { CategoryBreakdown } from './SummaryCharts'
import { metricAppearance } from './metricAppearance'
import { SummaryMetricCard } from './SummaryMetricCard'
import { calendarRange, summarize, summaryPeriod, summaryPeriodQuery, type PeriodRange } from './summaryData'

const headingKeys = {
  balance: 'summary.closingBalance',
  income: 'transactions.types.income',
  expense: 'transactions.types.expense',
} as const

function signedRupiah(amount: bigint) {
  if (amount === 0n) return formatRupiah(amount)
  return (amount < 0n ? '−' : '+') + formatRupiah(amount < 0n ? -amount : amount)
}

function BalanceDetail({ result, end }: { result: ReturnType<typeof summarize>; end: string }) {
  const { t, i18n } = useTranslation()
  const wallets = result.walletTotals.slice().sort((a, b) => a.wallet.name.localeCompare(b.wallet.name, i18n.language))
  const other = result.closingBalance - result.openingBalance - result.newWalletBalances - result.net - result.adjustments
  const entries = [
    { label: t('summary.openingBalance'), value: formatRupiah(result.openingBalance), tone: 'text-foreground' },
    ...(result.newWalletBalances ? [{ label: t('summary.newWalletBalances'), value: signedRupiah(result.newWalletBalances), tone: 'text-foreground' }] : []),
    { label: t('transactions.types.income'), value: signedRupiah(result.income), tone: 'text-income-ink' },
    { label: t('transactions.types.expense'), value: signedRupiah(-result.expenses), tone: 'text-expense-ink' },
    ...(result.adjustments ? [{ label: t('transactions.types.adjustment'), value: signedRupiah(result.adjustments), tone: 'text-foreground' }] : []),
    ...(other ? [{ label: t('summary.otherBalanceChanges'), value: signedRupiah(other), tone: 'text-foreground' }] : []),
  ]

  return <>
    <SummaryMetricCard metric="balance" label={t('summary.closingBalance')} amount={result.closingBalance}>
      {t('summary.asOf', { date: formatDate(end, i18n.language === 'en' ? 'en' : 'id', 'long') })}
    </SummaryMetricCard>
    <section className="space-y-2">
      <h2 className="text-lg font-bold tracking-tight">{t('summary.balancesByWallet')}</h2>
      {wallets.length ? <dl className="divide-y rounded-2xl border bg-card px-4">
        {wallets.map(({ wallet, amount }) => <div key={wallet.id} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2.5 text-sm">
          <dt className="min-w-0 break-words text-muted-foreground">{wallet.name}</dt>
          <dd className="font-medium tabular-nums">{formatRupiah(amount)}</dd>
        </div>)}
      </dl> : <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">{t('manage.empty.wallets')}</p>}
    </section>
    <section className="space-y-2">
      <h2 className="text-lg font-bold tracking-tight">{t('summary.balanceCalculation')}</h2>
      <dl className="rounded-2xl border bg-card p-4 text-sm">
        {entries.map(({ label, value, tone }) => <div key={label} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-1.5">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className={`font-medium tabular-nums ${tone}`}>{value}</dd>
        </div>)}
        <div className="mt-1 flex flex-wrap justify-between gap-x-3 gap-y-1 border-t pt-2.5 font-semibold">
          <dt>{t('summary.closingBalance')}</dt>
          <dd className="tabular-nums">{formatRupiah(result.closingBalance)}</dd>
        </div>
        <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <dt>{t('summary.net')}</dt>
          <dd className="tabular-nums">{signedRupiah(result.net)}</dd>
        </div>
      </dl>
    </section>
  </>
}

function CashFlowDetail({ metric, data, range, result }: {
  metric: 'income' | 'expense'
  data: TransactionData
  range: PeriodRange
  result: ReturnType<typeof summarize>
}) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language === 'en' ? 'en' : 'id'
  const income = metric === 'income'
  const total = income ? result.income : result.expenses
  const appearance = metricAppearance[metric]
  const Icon = appearance.icon
  const categories = new Map(data.categories.map(item => [item.id, getCategoryName(item, t)]))
  const wallets = new Map(data.wallets.map(item => [item.id, item.name]))
  const categoryText = (id: string | null) =>
    id ? categories.get(id) ?? t('budget.missingCategory') : t('summary.uncategorized')
  const transactions = data.items
    .filter(item => item.type === metric && !item.balanceAdjustment && item.date >= range.start && item.date <= range.end)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const breakdown = (income ? result.incomeCategories : result.categories)
    .map(({ id, amount }) => ({ name: categoryText(id), amount }))

  return <>
    <SummaryMetricCard metric={metric} label={t(income ? 'summary.totalIncome' : 'summary.totalExpenses')} amount={total} large>
      {t('summary.transactionCount', { count: transactions.length })}
    </SummaryMetricCard>
    <section className="space-y-2">
      <h2 className="text-lg font-bold tracking-tight">{t(income ? 'summary.incomeSources' : 'summary.spendingByCategory')}</h2>
      <CategoryBreakdown categories={breakdown} total={total} income={income} empty={income ? t('summary.noIncome') : undefined} />
    </section>
    <section className="space-y-2">
      <h2 className="text-lg font-bold tracking-tight">{t(income ? 'summary.incomeHistory' : 'summary.expenseHistory')}</h2>
      {transactions.length ? <ul className="divide-y rounded-2xl border bg-card">
        {transactions.slice(0, 5).map(item => <li key={item.id}>
          <Link state={{ from: true }} to={`/transactions/${encodeURIComponent(item.linkedTransferId ?? item.id)}/edit`} className="flex min-h-14 flex-wrap items-center gap-2.5 px-3.5 py-2.5 hover:bg-muted/60">
            <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${appearance.card} ${appearance.tone}`}>
              <Icon size={16} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 basis-24">
              <span className="block break-words text-sm font-semibold">{item.note || categoryText(item.categoryId ?? null)}</span>
              <span className="block break-words text-xs text-muted-foreground">
                {formatDate(item.date, lang, 'short')} · {wallets.get(item.walletId) ?? t('transactions.unknown')}
              </span>
            </span>
            <span className={`ml-auto text-sm font-medium tabular-nums ${appearance.tone}`}>{signedRupiah(BigInt(item.amount) * (income ? 1n : -1n))}</span>
          </Link>
        </li>)}
      </ul> : <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">{t('transactions.empty')}</p>}
    </section>
  </>
}

export function SummaryDetailPage() {
  const { metric } = useParams()
  const { t, i18n } = useTranslation()
  const [search] = useSearchParams()
  const today = useLocalToday()
  const { data, failed, retry } = useTransactionData()
  if (metric !== 'balance' && metric !== 'income' && metric !== 'expense') return <Navigate to="/summary" replace />

  const { month, mode } = summaryPeriod(search, today)
  const range = calendarRange(month, mode)
  const result = data ? summarize(data.wallets, data.items, range) : null
  const lang = i18n.language === 'en' ? 'en' : 'id'
  const formatter = new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'id-ID', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  })
  const dates = formatter.formatRange(new Date(`${range.start}T00:00:00Z`), new Date(`${range.end}T00:00:00Z`))
  const action = metric === 'balance' ? '/wallets' :
    `/transactions?${new URLSearchParams({ type: metric, [mode]: mode === 'year' ? month.slice(0, 4) : month })}`
  const Icon = metricAppearance[metric].icon
  return <section className="mx-auto flex min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-2xl flex-col gap-4 px-5 pb-5 md:min-h-[calc(100dvh-3rem)]">
    <Link to={`/summary?${summaryPeriodQuery(month, mode)}`} className="inline-flex min-h-11 self-start items-center gap-2 rounded-lg text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft size={16} aria-hidden="true" />{t('page.summary')}
    </Link>
    <header className="flex items-start justify-between gap-3">
      <div>
        <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight">{t(headingKeys[metric])}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('summary.detailPeriod', { dates })}</p>
      </div>
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary-ink"><Icon size={20} aria-hidden="true" /></span>
    </header>
    {!result || !data || failed ? <TransactionLoadState failed={failed} retry={retry} /> :
      metric === 'balance' ? <BalanceDetail result={result} end={range.end} /> : <CashFlowDetail metric={metric} data={data} range={range} result={result} />}
    <div className="mt-auto pt-3">
      <Button asChild className="h-12 w-full rounded-xl">
        <Link to={action}>
          {t(metric === 'balance' ? 'summary.viewWallets' : 'summary.viewTransactions')}
          {metric === 'balance' ? <Wallet aria-hidden="true" /> : <List aria-hidden="true" />}
        </Link>
      </Button>
    </div>
  </section>
}
