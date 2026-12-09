import { ArrowLeft, Check, ChevronDown, Info, Pencil, Tag } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getCategoryName } from '@/data/categoryName'
import { useStore } from '@/data/StoreProvider'
import type { Budget, BudgetPeriod, Category } from '@/data/types'
import { RupiahInput } from '@/components/ui/rupiah-input'
import { formatRupiahInput, readWholeRupiah } from '@/lib/money'
import { localToday } from '@/lib/date'
import { entryIcons } from '@/lib/entryIcons'

const cycles = ['monthly', 'weekly', 'custom'] as const
const fieldClass = 'h-12 rounded-xl border-border bg-card px-3 shadow-none dark:bg-card'
const selectClass = `w-full border text-base focus-visible:outline-2 ${fieldClass}`
const days = Array.from({ length: 28 }, (_, index) => index + 1)
const weekdays = [1, 2, 3, 4, 5, 6, 0]

function newBudget(fields: Omit<Budget, 'id' | 'archived' | 'createdAt'>): Budget {
  return { ...fields, id: crypto.randomUUID(), archived: false, createdAt: new Date().toISOString() }
}

export function BudgetEditor({ budget, categories, done }: {
  budget?: Budget
  categories: Category[]
  done(created?: Budget): void
}) {
  const { t, i18n } = useTranslation()
  const store = useStore()
  const [original] = useState(budget)
  const [name, setName] = useState(budget?.name ?? '')
  const [amount, setAmount] = useState(budget ? formatRupiahInput(budget.amount) : '')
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
  const selectedCategoryNames = expenseCategories
    .filter(category => categoryIds.includes(category.id))
    .map(category => getCategoryName(category, t))
  const weekdayFormatter = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', timeZone: 'UTC' })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    const numeric = readWholeRupiah(amount)
    const allowedIds = new Set(expenseCategories.map(category => category.id))
    const selected = categoryIds.filter(id => allowedIds.has(id))
    if (!name.trim()) return setError(t('manage.invalidName'))
    if (!Number.isSafeInteger(numeric) || numeric <= 0) {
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
        const created = newBudget(fields)
        await store.budgets.create(created)
        done(created)
        return
      }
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
      done()
    } catch {
      setError(t('manage.writeFailed'))
      busy.current = false
      setSaving(false)
    }
  }

  return <form onSubmit={submit} className={`flex flex-col gap-4 ${budget ? '' : 'min-h-[calc(100dvh-6.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] md:min-h-[calc(100dvh-5rem)]'}`}>
    {!budget && <Button type="button" variant="ghost" className="-ml-2 h-11 self-start px-2 text-muted-foreground" disabled={saving} onClick={() => done()}>
      <ArrowLeft className="size-5 text-foreground" aria-hidden="true" />{t('page.budgets')}
    </Button>}
    <header>
      <h1 className="text-3xl font-bold tracking-tight">{t(budget ? 'budget.edit' : 'budget.createTitle')}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t('budget.editorHint')}</p>
    </header>
    <div className="space-y-2">
      <Label htmlFor="budget-name">{t('manage.name')}</Label>
      <Input id="budget-name" autoFocus className={fieldClass} maxLength={80} value={name} onChange={event => setName(event.target.value)} />
    </div>
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{t('budget.categories')}</legend>
      {expenseCategories.length ? <details className="group rounded-xl border bg-card">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
          <Tag className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 wrap-anywhere">
            {selectedCategoryNames.join(', ') || t('budget.chooseCategories')}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="grid grid-cols-2 gap-2 border-t p-2">
          {expenseCategories.map(category => {
            const Icon = entryIcons[category.icon as keyof typeof entryIcons] ?? Tag
            return <label key={category.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm font-medium has-checked:bg-primary-soft has-checked:text-primary-ink hover:bg-muted">
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 wrap-anywhere">{getCategoryName(category, t)}</span>
              <input type="checkbox" className="size-4 shrink-0 accent-primary focus-visible:outline-2" checked={categoryIds.includes(category.id)}
                onChange={event => {
                  const checked = event.target.checked
                  setCategoryIds(previous => checked ? [...previous, category.id] : previous.filter(id => id !== category.id))
                }} />
            </label>
          })}
        </div>
      </details> : <p className="text-sm text-muted-foreground">{t('budget.noCategories')}</p>}
    </fieldset>
    <div className={`grid gap-3 ${period === 'custom' ? 'sm:grid-cols-2' : 'grid-cols-2'}`}>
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
      {period === 'custom' && <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <Label htmlFor="budget-start">{t('budget.startDate')}</Label>
          <Input id="budget-start" type="date" required min="0001-01-01" max="9999-12-31" value={startDate} className={fieldClass} onChange={event => setStartDate(event.target.value)} />
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="budget-end">{t('budget.endDate')}</Label>
          <Input id="budget-end" type="date" required min="0001-01-01" max="9999-12-31" value={endDate} className={fieldClass} onChange={event => setEndDate(event.target.value)} />
        </div>
      </div>}
    </div>
    <div className="relative [&_div.flex]:rounded-2xl [&_div.flex]:border [&_div.flex]:border-primary/50 [&_div.flex]:bg-primary-soft [&_div.flex]:px-3.5 [&_div.flex]:py-1 [&_div.flex]:pr-10 [&_div.flex]:focus-within:ring-2 [&_div.flex]:focus-within:ring-ring [&_div.flex>span]:text-xl [&_input]:border-0 [&_input]:bg-transparent [&_input]:px-1 [&_input]:text-3xl [&_input]:shadow-none [&_input]:focus-visible:ring-0 dark:[&_input]:bg-transparent">
      <RupiahInput label={t('budget.amount')} value={amount} onChange={setAmount} large />
      <Pencil className="pointer-events-none absolute right-3.5 bottom-6 size-4 text-primary-ink" aria-hidden="true" />
    </div>
    <p className="flex items-center gap-2.5 rounded-xl bg-primary-soft px-3.5 py-3 text-sm text-primary-ink">
      <Info className="size-5 shrink-0" aria-hidden="true" />{t('budget.automaticHint')}
    </p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="mt-auto flex flex-row-reverse flex-wrap gap-2 pt-2">
      <Button type="submit" className="h-[3.25rem] flex-1 rounded-2xl font-semibold" disabled={saving || !expenseCategories.length}>
        {t('budget.save')}<Check aria-hidden="true" />
      </Button>
      <Button type="button" variant="outline" className="h-[3.25rem] rounded-2xl" disabled={saving} onClick={() => done()}>{t('common.cancel')}</Button>
    </div>
  </form>
}
