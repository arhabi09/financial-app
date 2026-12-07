import { useTranslation } from 'react-i18next'
import type { Budget } from '@/data/types'
import type { TransactionData } from '@/features/transactions/useTransactionData'
import { formatDate } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import { budgetPeriod, measureBudget } from './budgetPeriods'

const barColors = { good: 'bg-emerald-600', warning: 'bg-amber-500', over: 'bg-red-600' }

export function BudgetProgress({ budget, range, data, today }: {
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
