import { useTranslation } from 'react-i18next'
import { budgetTones } from './budgetTones'

export function BudgetMeter({ percent, tone }: {
  percent: number
  tone: keyof typeof budgetTones
}) {
  const { t } = useTranslation()
  const value = Math.min(percent, 100)

  return <div role="progressbar" aria-label={t('budget.progress')} aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={value} aria-valuetext={`${percent}%`}
    className="h-2 overflow-hidden rounded-full bg-muted">
    <div className={`h-full rounded-full bg-current ${budgetTones[tone].ink}`} style={{ width: `${value}%` }} />
  </div>
}
