import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { formatRupiah } from '@/lib/money'

import { metricAppearance, type SummaryMetric } from './metricAppearance'

export function SummaryMetricCard({ metric, label, amount, to, children, large = false }: {
  metric: SummaryMetric
  label: string
  amount: bigint
  to?: string
  children?: ReactNode
  large?: boolean
}) {
  const { icon: Icon, card, tone } = metricAppearance[metric]
  const isLarge = large || metric === 'balance'
  const content = <>
    <div className={`flex items-start justify-between gap-2 text-xs font-semibold sm:text-sm ${tone}`}>
      <span className="inline-flex min-w-0 items-start gap-1.5">
        <Icon size={16} className="shrink-0" aria-hidden="true" />
        {label}
      </span>
      {to && <ChevronRight size={16} className="shrink-0" aria-hidden="true" />}
    </div>
    <p className={`mt-1.5 break-words tabular-nums ${isLarge ? 'text-[clamp(1.75rem,8vw,3rem)] font-medium leading-tight tracking-tight' : 'text-base font-medium leading-snug tracking-tight sm:text-2xl'}`}>
      {metric !== 'balance' && amount > 0n ? metric === 'income' ? '+' : '−' : ''}{formatRupiah(amount)}
    </p>
    {children && <div className={`mt-2 text-xs ${tone}`}>{children}</div>}
  </>
  const classes = `block min-w-0 rounded-2xl ${isLarge ? 'p-5' : 'p-3 sm:p-4'} ${card}`
  return to ? <Link to={to} className={`${classes} transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2`}>{content}</Link> :
    <div className={classes}>{content}</div>
}
