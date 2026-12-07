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

const palette = ['#0f766e', '#b45309', '#4f46e5', '#be185d', '#0369a1', '#a21caf', '#4d7c0f', '#9a3412']
const incomeColor = 'bg-teal-600 dark:bg-teal-400'
const expenseColor = 'bg-amber-600 dark:bg-amber-400'

function ratio(part: bigint, total: bigint) {
  return total ? Number(part * 10000n / total) / 100 : 0
}

function donutSegments(categories: CategorySpend[], total: bigint) {
  let running = 0n
  const segments: string[] = []
  for (const [index, { amount }] of categories.entries()) {
    const start = ratio(running, total)
    running += amount
    segments.push(`${palette[index % palette.length]} ${start}% ${ratio(running, total)}%`)
  }
  return segments.join(',')
}

export function CategoryBreakdown({ categories, total, donut }: { categories: CategorySpend[]; total: bigint; donut: boolean }) {
  const { t } = useTranslation()
  const displayed = donut ? categories : categories.slice(0, 5)

  return <>
    {donut && total > 0n && <div className="relative mx-auto my-5 grid size-40 place-items-center rounded-full sm:size-48"
      aria-hidden="true" style={{ background: `conic-gradient(${donutSegments(displayed, total)})` }}>
      <div className="grid size-[68%] place-items-center rounded-full bg-card p-2">
        <span className="break-all text-center text-sm font-semibold tabular-nums">{formatRupiah(total)}</span>
      </div>
    </div>}
    {displayed.length ? <ul className="divide-y">
      {displayed.map(({ name, amount }, index) => <li key={index} className="flex items-start justify-between gap-3 py-2 text-sm">
        <span className="flex min-w-0 items-start gap-2">
          <span className="mt-1 size-3 shrink-0 rounded-full" style={{ backgroundColor: palette[index % palette.length] }} aria-hidden="true" />
          <span className="break-words">{name}</span>
        </span>
        <span className="shrink-0 font-semibold tabular-nums">{formatRupiah(amount)}</span>
      </li>)}
    </ul> : <p className="text-sm text-muted-foreground">{t('summary.noExpenses')}</p>}
  </>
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
