import { useTranslation } from 'react-i18next'
import { formatRupiah } from '@/lib/money'

interface CategorySpend {
  name: string
  amount: bigint
}

interface MonthFlow {
  name: string
  short: string
  income: bigint
  expenses: bigint
}

const palette = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)']
const incomeColor = 'bg-[var(--chart-3)]'
const expenseColor = 'bg-[var(--chart-4)]'

function ratio(part: bigint, total: bigint) {
  return total ? Number(part * 10000n / total) / 100 : 0
}

export function CategoryBreakdown({ categories, total, empty, income = false }: {
  categories: CategorySpend[]
  total: bigint
  empty?: string
  income?: boolean
}) {
  const { t } = useTranslation()
  if (!categories.length) return <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">{empty ?? t('summary.noExpenses')}</p>

  return <ul className="space-y-3 rounded-2xl border bg-card p-4">
    {categories.map(({ name, amount }, index) => <li key={index} className="min-w-0 space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
        <span className="min-w-0 break-words font-semibold">{name}</span>
        <span className="tabular-nums">{formatRupiah(amount)}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div className="h-full rounded-full" style={{
          width: `${ratio(amount, total)}%`,
          backgroundColor: income ? 'var(--chart-3)' : palette[index % palette.length],
        }} />
      </div>
    </li>)}
  </ul>
}

export function MonthlyCashFlow({ months }: { months: MonthFlow[] }) {
  const { t } = useTranslation()
  const max = months.reduce((top, month) => {
    const peak = month.income > month.expenses ? month.income : month.expenses
    return peak > top ? peak : top
  }, 0n)

  return <>
    <div className="flex flex-wrap gap-3 text-xs">
      <span className="flex items-center gap-1.5"><span aria-hidden="true" className={`size-2.5 rounded-sm ${incomeColor}`} />{t('transactions.types.income')}</span>
      <span className="flex items-center gap-1.5"><span aria-hidden="true" className={`size-2.5 rounded-sm ${expenseColor}`} />{t('transactions.types.expense')}</span>
    </div>
    {max === 0n && <p className="text-sm text-muted-foreground">{t('summary.noCashFlow')}</p>}
    <div role="region" aria-label={t('summary.cashFlow')} tabIndex={0}
      className="overflow-x-auto rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <div className="grid min-w-[25rem] grid-cols-12 gap-2" aria-hidden="true">
        {months.map(month => <div key={month.name} className="min-w-0 text-center">
          <div className="flex h-36 items-end justify-center gap-1 border-b pb-px"
            title={`${month.name}\n${t('transactions.types.income')} ${formatRupiah(month.income)}\n${t('transactions.types.expense')} ${formatRupiah(month.expenses)}`}>
            <span className={`w-2.5 rounded-t ${incomeColor}`} style={{ height: `${ratio(month.income, max)}%` }} />
            <span className={`w-2.5 rounded-t ${expenseColor}`} style={{ height: `${ratio(month.expenses, max)}%` }} />
          </div>
          <span className="text-[0.65rem] text-muted-foreground">{month.short}</span>
        </div>)}
      </div>
    </div>
    <details className="rounded-lg border p-2">
      <summary className="cursor-pointer p-1 text-sm font-medium">{t('summary.monthlyValues')}</summary>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b text-left">
            <th className="p-2" scope="col">{t('transactions.month')}</th>
            <th className="p-2 text-right" scope="col">{t('transactions.types.income')}</th>
            <th className="p-2 text-right" scope="col">{t('transactions.types.expense')}</th>
          </tr></thead>
          <tbody>{months.map(month => <tr key={month.name} className="border-b last:border-0">
            <th className="p-2 text-left font-normal" scope="row">{month.name}</th>
            <td className="p-2 text-right tabular-nums">{formatRupiah(month.income)}</td>
            <td className="p-2 text-right tabular-nums">{formatRupiah(month.expenses)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>
  </>
}
