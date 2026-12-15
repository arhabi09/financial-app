import { useDraftGuard } from '@/app/useDraftGuard'
import { EntryPicker } from '@/features/manage/EntryPicker'
import { walletBalances } from '@/features/manage/walletBalance'
import { ArrowLeft, CalendarClock, ChevronRight, CircleAlert, Pause, Play, Plus, Repeat } from 'lucide-react'
import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RupiahInput } from '@/components/ui/rupiah-input'
import { useStore } from '@/data/StoreProvider'
import type { RecurringFrequency, RecurringMode, RecurringRule, Transaction, TransactionType } from '@/data/types'
import { formatDate, localToday } from '@/lib/date'
import { formatRupiah, formatRupiahInput, readWholeRupiah } from '@/lib/money'
import { useLocalToday } from '@/lib/useLocalToday'
import { cn } from '@/lib/utils'
import { savingsGoalPath, type SavingsDeposit } from '@/features/goals/savingsDeposit'
import { transactionTypes } from '@/features/transactions/transactionFields'
import { TransactionLoadState } from '@/features/transactions/TransactionLoadState'
import { useTransactionData, type TransactionData } from '@/features/transactions/useTransactionData'
import { requestReminderPermission } from './reminders'
import { FREQUENCIES, REMINDER_OPTIONS, reminderValue, type Reminder } from './scheduleForm'
import { describeFrequency, ruleName } from './recurringText'
import { ruleProblem } from './runner'
import { addDays, nextOccurrence } from './schedule'
import { useRecurringData } from './useRecurring'

const selectClass = 'h-12 w-full rounded-xl border border-border bg-card px-3 text-base font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm'
const rupiahClass = '[&_[data-slot=label]]:font-semibold [&_label+div]:rounded-xl [&_label+div]:border [&_label+div]:border-border [&_label+div]:bg-card [&_label+div]:px-3 [&_input]:h-12 [&_input]:border-0 [&_input]:bg-transparent! [&_input]:px-1 [&_input]:shadow-none [&_input]:focus-visible:ring-0'

function language(code: string) {
  return code === 'en' ? 'en' : 'id'
}

function PageShell({ back, backLabel, title, description, children }: { back: string; backLabel?: string; title: string; description?: string; children: ReactNode }) {
  const { t } = useTranslation()
  return <section className="mx-auto flex max-w-lg flex-col gap-4 px-5 pt-3 pb-5 md:px-0">
    <Link to={back} className="inline-flex min-h-11 items-center gap-2.5 self-start text-xs font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft size={18} className="text-foreground" aria-hidden="true" />{backLabel ?? t(back === '/more' ? 'page.more' : 'recurring.title')}
    </Link>
    <header className="space-y-1.5">
      <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight">{title}</h1>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
    </header>
    {children}
  </section>
}

export function RecurringListPage() {
  const { t, i18n } = useTranslation()
  const store = useStore()
  const today = useLocalToday()
  const { data, failed, retry } = useTransactionData()
  const recurring = useRecurringData()
  const rules = recurring.data?.rules.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  return <PageShell back="/more" title={t('recurring.title')} description={t('recurring.description')}>
    <Button asChild className="h-11 self-start"><Link to="/more/recurring/new"><Plus size={17} aria-hidden="true" />{t('recurring.add')}</Link></Button>
    {!data || !rules || failed || recurring.failed ? <TransactionLoadState failed={failed || recurring.failed} retry={retry} /> :
      !rules.length ? <p className="rounded-2xl border border-dashed p-5 text-sm text-muted-foreground">{t('recurring.empty')}</p> :
        <ul className="divide-y rounded-2xl border bg-card px-3">
          {rules.map(rule => {
            const next = rule.paused ? undefined : nextOccurrence(rule, rule.checkedThrough && rule.checkedThrough >= today ? today : (rule.checkedThrough ?? rule.startDate))
            const problem = ruleProblem(rule, data.wallets, data.categories)
            const status = problem ? t(`recurring.problem.${problem}`)
              : rule.paused ? t('recurring.paused')
                : next ? t('recurring.next', { date: formatDate(next, language(i18n.language), 'short') }) : t('recurring.ended')
            return <li key={rule.id} className="flex items-center gap-2 py-2">
              <Link to={`/more/recurring/${encodeURIComponent(rule.id)}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl py-1 hover:bg-muted/60">
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary-ink"><Repeat size={18} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block wrap-anywhere font-semibold">{ruleName(rule, data.wallets, data.categories, t)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {formatRupiah(rule.amount)} · {describeFrequency(rule, t)} · {t(`recurring.modes.${rule.mode}`)}
                  </span>
                  <span className={cn('block text-xs', problem ? 'text-destructive' : 'text-muted-foreground')}>{status}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
              <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0"
                aria-label={t(rule.paused ? 'recurring.resumeNamed' : 'recurring.pauseNamed', { name: ruleName(rule, data.wallets, data.categories, t) })}
                onClick={() => void store.recurring.update(rule.id, {
                  paused: !rule.paused, updatedAt: new Date().toISOString(),
                  // Resuming does not bring back the occurrences that passed while paused.
                  ...(rule.paused && addDays(today, -1) > (rule.checkedThrough ?? '') && { checkedThrough: addDays(today, -1) }),
                })}>
                {rule.paused ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
              </Button>
            </li>
          })}
        </ul>}
  </PageShell>
}

type EndKind = 'never' | 'date' | 'count'

function timestamp() {
  return new Date().toISOString()
}

/** Schedule fields shared by the rule form and the transaction form's "repeat" switch. */
export function ScheduleFields({ frequency, interval, mode, reminder, onChange, compact }: {
  frequency: RecurringFrequency
  interval: number
  mode: RecurringMode
  reminder: Reminder
  onChange(patch: Partial<{ frequency: RecurringFrequency; interval: number; mode: RecurringMode; reminder: Reminder }>): void
  compact?: boolean
}) {
  const { t } = useTranslation()
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-3">
      <div className="space-y-1.5">
        <Label htmlFor="rec-frequency" className="font-semibold">{t('recurring.frequency')}</Label>
        <select id="rec-frequency" className={selectClass} value={frequency}
          onChange={event => onChange({ frequency: event.target.value as RecurringFrequency })}>
          {FREQUENCIES.map(value => <option key={value} value={value}>{t(`recurring.frequencies.${value}`)}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="rec-interval" className="font-semibold">{t('recurring.interval')}</Label>
        <select id="rec-interval" className={selectClass} value={interval}
          onChange={event => onChange({ interval: Number(event.target.value) })}>
          {Array.from({ length: 12 }, (_, index) => index + 1).map(value =>
            <option key={value} value={value}>{describeFrequency({ frequency, interval: value }, t)}</option>)}
        </select>
      </div>
    </div>
    <fieldset className="space-y-1.5">
      <legend className="mb-1.5 text-sm font-semibold">{t('recurring.mode')}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {(['confirm', 'auto'] as const).map(value => <label key={value}
          className="flex min-h-11 cursor-pointer gap-2.5 rounded-xl border border-border bg-card p-3 has-checked:border-primary-ink has-checked:bg-primary-soft">
          <input type="radio" name="rec-mode" value={value} checked={mode === value} className="mt-1 accent-primary"
            onChange={() => onChange({ mode: value })} />
          <span className="text-sm">
            <span className="block font-semibold">{t(`recurring.modes.${value}`)}</span>
            {!compact && <span className="block text-xs text-muted-foreground">{t(`recurring.modeHints.${value}`)}</span>}
          </span>
        </label>)}
      </div>
    </fieldset>
    <div className="space-y-1.5">
      <Label htmlFor="rec-reminder" className="font-semibold">{t('recurring.reminder')}</Label>
      <select id="rec-reminder" className={selectClass} value={reminder}
        onChange={event => onChange({ reminder: event.target.value as Reminder })}>
        {REMINDER_OPTIONS.map(value => <option key={value} value={value}>{t(`recurring.reminders.${value}`)}</option>)}
      </select>
    </div>
  </div>
}

function RuleEditor({ data, rule, source, savingsDeposit }: { data: TransactionData; rule?: RecurringRule; source?: Transaction; savingsDeposit?: SavingsDeposit }) {
  const { t } = useTranslation()
  const store = useStore()
  const navigate = useNavigate()
  const template = rule ?? source
  const [type, setType] = useState<TransactionType>(template?.type ?? (savingsDeposit ? 'transfer' : 'expense'))
  const initialAmount = template?.amount ?? savingsDeposit?.amount
  const [amount, setAmount] = useState(initialAmount === undefined ? '' : formatRupiahInput(initialAmount))
  const [walletId, setWalletId] = useState(template?.walletId ?? savingsDeposit?.sourceId ?? '')
  const [toWalletId, setToWalletId] = useState(template?.toWalletId ?? savingsDeposit?.walletId ?? '')
  const [categoryId, setCategoryId] = useState(template?.categoryId ?? '')
  const [note, setNote] = useState(template?.note ?? '')
  const [startDate, setStartDate] = useState(() => rule?.startDate ?? source?.date ?? savingsDeposit?.startDate ?? localToday())
  const [schedule, setSchedule] = useState({
    frequency: rule?.frequency ?? 'monthly' as RecurringFrequency,
    interval: rule?.interval ?? 1,
    mode: rule?.mode ?? 'confirm' as RecurringMode,
    reminder: (rule ? rule.remindDaysBefore === undefined ? 'none' : String(rule.remindDaysBefore) : '1') as Reminder,
  })
  const [end, setEnd] = useState<EndKind>(rule?.endDate ? 'date' : rule?.maxCount ? 'count' : 'never')
  const [endDate, setEndDate] = useState(rule?.endDate ?? '')
  const [maxCount, setMaxCount] = useState(rule?.maxCount ? String(rule.maxCount) : '12')
  const [error, setError] = useState('')

  const today = useLocalToday()
  const balances = useMemo(() => walletBalances(data.items, today), [data.items, today])
  const lock = useRef(false)
  const [saving, setSaving] = useState(false)
  const release = useDraftGuard([type, amount, walletId, toWalletId, categoryId, note, startDate, schedule, end, endDate, maxCount])
  const wallets = data.wallets.filter(wallet => !wallet.archived || wallet.id === template?.walletId || wallet.id === template?.toWalletId)
  const categories = data.categories.filter(category => category.type === type && (!category.archived || category.id === template?.categoryId))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = readWholeRupiah(amount)
    const count = Number(maxCount)
    if (!Number.isSafeInteger(value) || value <= 0) return setError(t('transactions.invalidAmount'))
    if (!wallets.some(wallet => wallet.id === walletId)) return setError(t('transactions.chooseWallet'))
    if (type === 'transfer' && (!wallets.some(wallet => wallet.id === toWalletId) || toWalletId === walletId)) return setError(t('transactions.chooseTarget'))
    if (type !== 'transfer' && !categories.some(category => category.id === categoryId)) return setError(t('transactions.chooseCategory'))
    if (!startDate) return setError(t('recurring.chooseStart'))
    if (end === 'date' && (!endDate || endDate < startDate)) return setError(t('recurring.invalidEnd'))
    if (end === 'count' && (!Number.isInteger(count) || count < 1 || count > 1000)) return setError(t('recurring.invalidCount'))
    const now = timestamp()
    const fields = {
      type, amount: value, walletId, note: note.trim(), startDate,
      toWalletId: type === 'transfer' ? toWalletId : undefined,
      categoryId: type === 'transfer' ? undefined : categoryId,
      frequency: schedule.frequency, interval: schedule.interval, mode: schedule.mode,
      remindDaysBefore: reminderValue(schedule.reminder),
      endDate: end === 'date' ? endDate : undefined,
      maxCount: end === 'count' ? count : undefined,
      updatedAt: now,
    }
    if (lock.current) return
    lock.current = true
    setSaving(true)
    setError('')
    try {
      if (fields.remindDaysBefore !== undefined) void requestReminderPermission()
      if (rule) await store.recurring.update(rule.id, fields)
      else {
        const created = Object.fromEntries(Object.entries({
          ...fields, id: crypto.randomUUID(), paused: false, createdAt: now,
          // A rule made from a saved transaction already has its first occurrence.
          generatedCount: source ? 1 : 0, checkedThrough: source ? source.date : undefined,
        }).filter(([, entry]) => entry !== undefined)) as unknown as RecurringRule
        await store.recurring.create(created)
        if (source && !source.recurringId) {
          try {
            await store.transactions.commit(data.revision, { put: [{ ...source, recurringId: created.id, updatedAt: now }], remove: [] })
          } catch {
            window.alert(t('ux.linkFailed'))
          }
        }
      }
      release()
    } catch {
      setError(t('manage.writeFailed'))
      lock.current = false
      setSaving(false)
      return
    }
    navigate(savingsDeposit ? savingsGoalPath(savingsDeposit) : '/more/recurring', { replace: true })
  }

  async function remove() {
    if (!rule) return
    const dues = await new Promise<string[]>(resolve => {
      const off = store.recurringDue.subscribe(items => {
        queueMicrotask(() => off())
        resolve(items.filter(due => due.ruleId === rule.id).map(due => due.id))
      })
    })
    for (const id of dues) await store.recurringDue.remove(id)
    await store.recurring.remove(rule.id)
    release()
    navigate('/more/recurring', { replace: true })
  }

  return <form onChange={() => setError('')} onSubmit={event => void submit(event)} className="flex flex-col gap-4">
    <fieldset>
      <legend className="sr-only">{t('manage.type')}</legend>
      <div className="grid grid-cols-3 gap-1 rounded-[0.875rem] bg-muted p-1">
        {transactionTypes.map(option => <button key={option} type="button" aria-pressed={type === option}
          className="min-h-11 rounded-xl px-1 text-xs font-semibold text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary-ink focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          onClick={() => { if (type !== option) { setType(option); setCategoryId(''); setError('') } }}>{t(`transactions.types.${option}`)}</button>)}
      </div>
    </fieldset>
    <div className={rupiahClass}><RupiahInput label={t('transactions.amount')} value={amount} onChange={setAmount} /></div>
    {type !== 'transfer' && <EntryPicker label={t('manage.title.categories')} hint={t('transactions.chooseCategory')}
      categories={categories} categoryType={type} allowCreate value={categoryId}
      onChange={id => { setCategoryId(id); setError('') }} />}
    {type === 'transfer' && wallets.length < 2 && <p className="rounded-xl bg-primary-soft p-3 text-sm">{t('ux.twoWallets')}</p>}
    <EntryPicker label={t(type === 'income' ? 'transactions.target' : 'transactions.source')} hint={t('transactions.chooseWallet')}
      wallets={wallets.filter(wallet => !(type === 'transfer' && savingsDeposit && wallet.id === toWalletId))}
      balances={balances} allowCreate value={walletId} onChange={id => {
        setWalletId(id)
        if (id === toWalletId) setToWalletId('')
        setError('')
      }} />
    {type === 'transfer' && <EntryPicker label={t('transactions.target')} hint={t('transactions.chooseTarget')}
      wallets={wallets.filter(wallet => wallet.id !== walletId)} balances={balances} allowCreate value={toWalletId}
      onChange={id => { setToWalletId(id); setError('') }} />}
    <div className="space-y-1.5">
      <Label htmlFor="rec-note" className="font-semibold">{t('transactions.note')}</Label>
      <Input id="rec-note" value={note} maxLength={500} className="h-12 rounded-xl" placeholder={t('recurring.notePlaceholder')}
        onChange={event => setNote(event.target.value)} />
    </div>
    <div className="space-y-1.5">
      <Label htmlFor="rec-start" className="font-semibold">{t('recurring.start')}</Label>
      <Input id="rec-start" type="date" required value={startDate} disabled={Boolean(source)} className="h-12 rounded-xl"
        onChange={event => setStartDate(event.target.value)} />
      <p className="text-xs text-muted-foreground">{t('recurring.startHint')}</p>
    </div>
    <ScheduleFields {...schedule} onChange={patch => setSchedule(current => ({ ...current, ...patch }))} />
    <div className="space-y-1.5">
      <Label htmlFor="rec-end" className="font-semibold">{t('recurring.end')}</Label>
      <select id="rec-end" className={selectClass} value={end} onChange={event => setEnd(event.target.value as EndKind)}>
        {(['never', 'date', 'count'] as const).map(value => <option key={value} value={value}>{t(`recurring.ends.${value}`)}</option>)}
      </select>
      {end === 'date' && <Input aria-label={t('recurring.endDate')} type="date" value={endDate} min={startDate} className="h-12 rounded-xl"
        onChange={event => setEndDate(event.target.value)} />}
      {end === 'count' && <Input aria-label={t('recurring.maxCount')} type="number" inputMode="numeric" min={1} max={1000} value={maxCount}
        className="h-12 rounded-xl" onChange={event => setMaxCount(event.target.value)} />}
    </div>
    {error && <p role="alert" className="flex items-start gap-2.5 rounded-xl bg-destructive/12 px-3.5 py-3 text-sm text-destructive">
      <CircleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />{error}
    </p>}
    <Button type="submit" className="h-[3.25rem] rounded-[1rem] font-semibold" disabled={saving || !wallets.length || (type === 'transfer' && wallets.length < 2)}>
      <CalendarClock size={17} aria-hidden="true" />{t(saving ? 'ux.saving' : 'recurring.save')}
    </Button>
    {rule && <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" disabled={saving} variant="outline" className="h-11 text-destructive">{t('recurring.delete')}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('recurring.deleteTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('recurring.deleteBody')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction onClick={() => void remove()}>{t('transactions.confirmDelete')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>}
  </form>
}

export function RecurringFormPage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const [search] = useSearchParams()
  const state = useLocation().state as { savingsDeposit?: SavingsDeposit; goalName?: string } | null
  const savingsDeposit = !id && !search.has('from') ? state?.savingsDeposit : undefined
  const { data, failed, retry } = useTransactionData()
  const recurring = useRecurringData()
  const rule = id ? recurring.data?.rules.find(entry => entry.id === id) : undefined
  const from = search.get('from')
  const source = from ? data?.items.find(item => item.id === from && !item.linkedTransferId && !item.balanceAdjustment) : undefined
  const loading = !data || !recurring.data
  return <PageShell back={savingsDeposit ? savingsGoalPath(savingsDeposit) : '/more/recurring'}
    backLabel={savingsDeposit ? state?.goalName ?? t('goals.title') : undefined} title={t(id ? 'recurring.edit' : 'recurring.new')}>
    {loading || failed || recurring.failed ? <TransactionLoadState failed={failed || recurring.failed} retry={retry} /> :
      id && !rule ? <p role="status" className="rounded-xl border p-4">{t('recurring.missing')}</p> :
        <RuleEditor key={id ?? from ?? savingsDeposit?.goalId ?? 'new'} data={data} rule={rule} source={source} savingsDeposit={savingsDeposit} />}
  </PageShell>
}
