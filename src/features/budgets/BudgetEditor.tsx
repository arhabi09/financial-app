import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getCategoryName } from '@/data/categoryName'
import { useStore } from '@/data/StoreProvider'
import type { Budget, BudgetPeriod, Category } from '@/data/types'
import { localToday } from '@/lib/date'

const cycles = ['monthly', 'weekly', 'custom'] as const
const selectClass = 'h-11 w-full rounded-lg border bg-background px-3 text-base'
const numberFormat = new Intl.NumberFormat('id-ID')
const days = Array.from({ length: 28 }, (_, index) => index + 1)
const weekdays = [1, 2, 3, 4, 5, 6, 0]

function newBudget(fields: Omit<Budget, 'id' | 'archived' | 'createdAt'>): Budget {
  return { ...fields, id: crypto.randomUUID(), archived: false, createdAt: new Date().toISOString() }
}

export function BudgetEditor({ budget, categories, done }: {
  budget?: Budget
  categories: Category[]
  done(): void
}) {
  const { t, i18n } = useTranslation()
  const store = useStore()
  const [original] = useState(budget)
  const [name, setName] = useState(budget?.name ?? '')
  const [amount, setAmount] = useState(budget ? numberFormat.format(budget.amount) : '')
  const [period, setPeriod] = useState<BudgetPeriod>(budget?.period ?? 'monthly')
  const [monthDay, setMonthDay] = useState(budget?.period === 'monthly' ? budget.startDay ?? 1 : 1)
  const [weekDay, setWeekDay] = useState(budget?.period === 'weekly' ? budget.startDay ?? 1 : 1)
  const [startDate, setStartDate] = useState(budget?.startDate ?? localToday())
  const [endDate, setEndDate] = useState(budget?.endDate ?? localToday())
  const [categoryIds, setCategoryIds] = useState(budget?.categoryIds ?? [])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const expenseCategories = categories.filter(category =>
    category.type === 'expense' && (!category.archived || budget?.categoryIds.includes(category.id)),
  )
  const weekdayFormatter = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', timeZone: 'UTC' })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    const numeric = Number(amount.trim().replaceAll('.', ''))
    const allowedIds = new Set(expenseCategories.map(category => category.id))
    const selected = categoryIds.filter(id => allowedIds.has(id))
    if (!name.trim()) return setError(t('manage.invalidName'))
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(amount.trim()) || !Number.isSafeInteger(numeric) || numeric <= 0) {
      return setError(t('budget.invalidAmount'))
    }
    if (!selected.length) return setError(t('budget.selectCategories'))
    if (period === 'custom' && (!startDate || !endDate || endDate < startDate)) {
      return setError(t('budget.invalidDates'))
    }

    const fields = {
      name: name.trim(), amount: numeric, categoryIds: selected, period,
      startDay: period === 'monthly' ? monthDay : period === 'weekly' ? weekDay : undefined,
      startDate: period === 'custom' ? startDate : undefined,
      endDate: period === 'custom' ? endDate : undefined,
    }
    busy.current = true
    setSaving(true)
    setError('')
    try {
      if (!original) {
        await store.budgets.create(newBudget(fields))
      } else {
        const patch: Partial<Omit<Budget, 'id'>> = {}
        if (fields.name !== original.name) patch.name = fields.name
        if (fields.amount !== original.amount) patch.amount = fields.amount
        if (selected.length !== original.categoryIds.length ||
          selected.some(id => !original.categoryIds.includes(id))) patch.categoryIds = selected
        const { period, startDay, startDate, endDate } = fields
        if (period !== original.period || startDay !== original.startDay ||
          startDate !== original.startDate || endDate !== original.endDate) {
          Object.assign(patch, { period, startDay, startDate, endDate })
        }
        if (Object.keys(patch).length) await store.budgets.update(original.id, patch)
      }
      done()
    } catch {
      setError(t('manage.writeFailed'))
      busy.current = false
      setSaving(false)
    }
  }

  return <form onSubmit={submit} className="space-y-5 rounded-xl border bg-card p-4 sm:p-6">
    <h2 className="text-lg font-semibold">{t(budget ? 'budget.edit' : 'budget.add')}</h2>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2">
        <Label htmlFor="budget-name">{t('manage.name')}</Label>
        <Input id="budget-name" autoFocus className="h-11" maxLength={80} value={name} onChange={event => setName(event.target.value)} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="budget-amount">{t('budget.amount')}</Label>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="text-muted-foreground">Rp</span>
          <Input id="budget-amount" inputMode="numeric" className="h-11" value={amount} onChange={event => setAmount(event.target.value)} />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="budget-period">{t('budget.period')}</Label>
        <select id="budget-period" value={period} onChange={event => setPeriod(event.target.value as BudgetPeriod)} className={selectClass}>
          {cycles.map(cycle => <option value={cycle} key={cycle}>{t(`budget.cycles.${cycle}`)}</option>)}
        </select>
      </div>
      {period === 'monthly' && <div className="space-y-2">
        <Label htmlFor="budget-month-day">{t('budget.monthDay')}</Label>
        <select id="budget-month-day" value={monthDay} onChange={event => setMonthDay(Number(event.target.value))} className={selectClass}>
          {days.map(day => <option key={day} value={day}>{day}</option>)}
        </select>
      </div>}
      {period === 'weekly' && <div className="space-y-2">
        <Label htmlFor="budget-week-day">{t('budget.weekDay')}</Label>
        <select id="budget-week-day" value={weekDay} onChange={event => setWeekDay(Number(event.target.value))} className={selectClass}>
          {weekdays.map(day => <option key={day} value={day}>{weekdayFormatter.format(new Date(Date.UTC(2024, 0, 7 + day)))}</option>)}
        </select>
      </div>}
      {period === 'custom' && <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Label htmlFor="budget-start">{t('budget.startDate')}</Label>
          <Input id="budget-start" type="date" required min="0001-01-01" max="9999-12-31" value={startDate} className="h-11" onChange={event => setStartDate(event.target.value)} />
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="budget-end">{t('budget.endDate')}</Label>
          <Input id="budget-end" type="date" required min="0001-01-01" max="9999-12-31" value={endDate} className="h-11" onChange={event => setEndDate(event.target.value)} />
        </div>
      </div>}
    </div>
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{t('budget.categories')}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {expenseCategories.map(category => <label key={category.id} className="flex min-h-11 items-center gap-3 rounded-lg border p-2 text-sm has-checked:border-primary">
          <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={categoryIds.includes(category.id)}
            onChange={event => {
              const checked = event.target.checked
              setCategoryIds(previous => checked ? [...previous, category.id] : previous.filter(id => id !== category.id))
            }} />
          <span className="break-words">{getCategoryName(category, t)}</span>
        </label>)}
      </div>
      {expenseCategories.length === 0 && <p className="text-sm text-muted-foreground">{t('budget.noCategories')}</p>}
    </fieldset>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" className="h-11" disabled={saving || !expenseCategories.length}>{t('budget.save')}</Button>
      <Button type="button" variant="outline" className="h-11" disabled={saving} onClick={done}>{t('common.cancel')}</Button>
    </div>
  </form>
}
