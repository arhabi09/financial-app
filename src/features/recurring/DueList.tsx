import { CalendarClock, Repeat } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useStore } from '@/data/StoreProvider'
import type { RecurringDue } from '@/data/types'
import { formatDate } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import { useLocalToday } from '@/lib/useLocalToday'
import { cn } from '@/lib/utils'
import type { TransactionData } from '@/features/transactions/useTransactionData'
import { describeFrequency, ruleName } from './recurringText'
import { pendingDues } from './runner'
import { addDays } from './schedule'
import { useRecurringData } from './useRecurring'

function Snooze({ due, onDone }: { due: RecurringDue; onDone(): void }) {
  const { t } = useTranslation()
  const store = useStore()
  const today = useLocalToday()
  const [date, setDate] = useState(addDays(due.date < today ? today : due.date, 1))
  return <form className="flex w-full flex-wrap items-end gap-2" onSubmit={event => {
    event.preventDefault()
    if (!date) return
    void store.recurringDue.update(due.id, { date })
    onDone()
  }}>
    <label className="min-w-40 flex-1 space-y-1 text-xs font-semibold">
      <span>{t('recurring.snoozeTo')}</span>
      <Input type="date" required min={today} value={date} className="h-11 rounded-xl" onChange={event => setDate(event.target.value)} />
    </label>
    <Button type="submit" variant="outline" className="h-11">{t('recurring.snoozeSave')}</Button>
    <Button type="button" variant="ghost" className="h-11" onClick={onDone}>{t('common.cancel')}</Button>
  </form>
}

/** Occurrences waiting for the user, shown above the transaction history. */
export function DueList({ data }: { data: TransactionData }) {
  const { t, i18n } = useTranslation()
  const store = useStore()
  const today = useLocalToday()
  const recurring = useRecurringData().data
  const [snoozing, setSnoozing] = useState('')
  if (!recurring) return null
  const dues = pendingDues(recurring)
  if (!dues.length) return null
  const rules = new Map(recurring.rules.map(rule => [rule.id, rule]))
  const language = i18n.language === 'en' ? 'en' : 'id'

  return <section aria-labelledby="due-title" className="space-y-3 rounded-2xl border border-primary-ink/30 bg-primary-soft/50 p-4">
    <h2 id="due-title" className="flex items-center gap-2 font-bold">
      <CalendarClock size={18} className="text-primary-ink" aria-hidden="true" />
      {t('recurring.dueTitle')} <span className="text-sm font-semibold text-muted-foreground">({dues.length})</span>
    </h2>
    <ul className="divide-y divide-border/70">
      {dues.map(due => {
        const rule = rules.get(due.ruleId)!
        const name = ruleName(rule, data.wallets, data.categories, t)
        const late = due.date < today
        return <li key={due.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-card text-primary-ink"><Repeat size={16} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <p className="wrap-anywhere font-semibold">{name}</p>
            <p className="text-xs text-muted-foreground">
              <span className={cn(late && 'font-semibold text-destructive')}>
                {t(late ? 'recurring.overdue' : 'recurring.dueOn', { date: formatDate(due.date, language, 'short') })}
              </span>
              {' · '}{describeFrequency(rule, t)}
            </p>
            {due.needsReview && <p className="text-xs text-destructive">{t('recurring.needsReview')}</p>}
          </div>
          <p className="font-semibold tabular-nums">{formatRupiah(rule.amount)}</p>
          {snoozing === due.id ? <Snooze due={due} onDone={() => setSnoozing('')} /> :
            <div className="flex w-full flex-wrap gap-2">
              <Button asChild size="sm" className="h-11 flex-1">
                <Link to="/transactions/new" state={{ due, from: '/transactions' }} aria-label={t('recurring.confirmNamed', { name })}>{t('recurring.confirm')}</Link>
              </Button>
              <Button type="button" size="sm" variant="outline" className="h-11" aria-label={t('recurring.snoozeNamed', { name })}
                onClick={() => setSnoozing(due.id)}>{t('recurring.snooze')}</Button>
              <Button type="button" size="sm" variant="ghost" className="h-11" aria-label={t('recurring.skipNamed', { name })}
                onClick={() => void store.recurringDue.remove(due.id)}>{t('recurring.skip')}</Button>
            </div>}
        </li>
      })}
    </ul>
  </section>
}
