import { ArrowLeft, CalendarDays, Check, ChevronDown, CircleAlert, Landmark, NotebookPen, Repeat, Tag, Wallet } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { savingsGoalPath, type SavingsDeposit } from '@/features/goals/savingsDeposit'
import { useAuth } from '@/auth/AuthProvider'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getCategoryName } from '@/data/categoryName'
import { useStore } from '@/data/StoreProvider'
import type { LedgerChange, RejectedLedgerChange } from '@/data/store'
import type { RecurringDue, RecurringFrequency, RecurringMode, RecurringRule, Transaction, TransactionType } from '@/data/types'
import { formatDate, localToday } from '@/lib/date'
import { entryIcons } from '@/lib/entryIcons'
import { RupiahInput } from '@/components/ui/rupiah-input'
import { cn } from '@/lib/utils'
import { formatRupiah, formatRupiahInput, readWholeRupiah } from '@/lib/money'
import { ScheduleFields } from '@/features/recurring/RecurringPages'
import { ruleFromTransaction, type Reminder } from '@/features/recurring/scheduleForm'
import { ruleName } from '@/features/recurring/recurringText'
import { requestReminderPermission } from '@/features/recurring/reminders'
import { transactionFor } from '@/features/recurring/schedule'
import { useRecurringData } from '@/features/recurring/useRecurring'
import { NaturalInput } from './NaturalInput'
import { ReceiptCapture } from './ReceiptCapture'
import { receiptNote } from './receiptDraft'
import { checkBalances, removeTransaction, transactionChange } from './ledger'
import { transactionSelectClass, transactionTypes } from './transactionFields'
import { TransactionLoadState } from './TransactionLoadState'
import { useTransactionData, type TransactionData } from './useTransactionData'

const fieldIconClass = 'pointer-events-none absolute left-3.5 top-1/2 size-[17px] -translate-y-1/2 text-muted-foreground'
const fieldClass = 'h-[3.125rem] rounded-xl border-border bg-card pl-10 font-medium shadow-none dark:bg-card'
const labelClass = 'font-semibold'
const rupiahFieldClass = '[&_[data-slot=label]]:font-semibold [&_label+div]:border [&_label+div]:px-3.5 [&_label+div]:focus-within:ring-2 [&_label+div]:focus-within:ring-ring [&_input]:border-0 [&_input]:bg-transparent! [&_input]:px-1 [&_input]:shadow-none [&_input]:focus-visible:ring-0'
const largeAmountClass = '[&_label+div]:rounded-[1rem] [&_label+div>span]:text-xl [&_input]:h-16 [&_input]:text-[1.875rem] [&_input]:tracking-tight'

function transactionTimestamp() {
  return new Date().toISOString()
}

function ValidationMessage({ children }: { children: string }) {
  return <p role="alert" className="flex items-start gap-2.5 rounded-xl bg-destructive/12 px-3.5 py-3 text-sm text-destructive">
    <CircleAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
    <span>{children}</span>
  </p>
}

type Recent = { walletId?: string; categoryId?: string }
function recentKey(uid: string, type: TransactionType) {
  return `financial-app:recent-transaction:${uid}:${type}`
}
function readRecent(uid: string, type: TransactionType): Recent {
  try {
    return JSON.parse(localStorage.getItem(recentKey(uid, type)) ?? '{}') ?? {}
  } catch {
    return {}
  }
}
function writeRecent(uid: string, item: Transaction) {
  try {
    localStorage.setItem(recentKey(uid, item.type), JSON.stringify({
      walletId: item.walletId, categoryId: item.categoryId,
    }))
  } catch {
    // Storage availability does not affect transaction writes.
  }
}

function DeleteTransactionButton({ transfer, saving, onDelete }: {
  transfer?: boolean
  saving: boolean
  onDelete(): void
}) {
  const { t } = useTranslation()
  return <AlertDialog>
    <AlertDialogTrigger asChild>
      <Button type="button" variant="outline" disabled={saving} className="h-11 text-destructive">{t('transactions.delete')}</Button>
    </AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{t('transactions.deleteTitle')}</AlertDialogTitle>
        <AlertDialogDescription>{t(transfer ? 'transactions.deleteTransfer' : 'transactions.deleteBody')}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
        <AlertDialogAction onClick={onDelete}>{t('transactions.confirmDelete')}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
}

function TransactionEditor({ data, item, recovery, due, savingsDeposit }: {
  data: TransactionData
  item?: Transaction
  recovery?: RejectedLedgerChange
  savingsDeposit?: SavingsDeposit
  /** A recurring occurrence being confirmed, with the rule it comes from. */
  due?: { entry: RecurringDue; rule: RecurringRule }
}) {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const uid = user?.uid ?? ''
  const store = useStore()
  const navigate = useNavigate()
  const proposed = recovery?.change.put.find(entry => !entry.linkedTransferId)
  const initial = proposed ?? item ?? (due && transactionFor(due.rule, due.entry, ''))
  const action = useLocation().state?.action
  const fresh = !initial && !savingsDeposit
  const [compact, setCompact] = useState(fresh && (action==='income' || action==='expense'))
  const [showDate, setShowDate] = useState(false)
  const [showNote, setShowNote] = useState(false)
  const [type, setType] = useState<TransactionType>(initial?.type ?? (savingsDeposit ? 'transfer' : action === 'income' ? 'income' : 'expense'))
  const [amount, setAmount] = useState(initial ? formatRupiahInput(initial.amount) : '')
  const [walletId, setWalletId] = useState(() => {
    const recent = initial?.walletId ?? readRecent(uid, type).walletId ?? ''
    return recent === savingsDeposit?.walletId ? '' : recent
  })
  const [toWalletId, setToWalletId] = useState(initial?.toWalletId ?? savingsDeposit?.walletId ?? '')
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? readRecent(uid, type).categoryId ?? '')
  const [date, setDate] = useState(initial?.date ?? localToday())
  const [note, setNote] = useState(initial?.note ?? '')
  const linkedFee = item && data.items.find(entry => entry.linkedTransferId === item.id)
  const initialFee = proposed
    ? recovery?.change.put.find(entry => entry.linkedTransferId === proposed.id)
    : linkedFee
  const [fee, setFee] = useState(initialFee ? formatRupiahInput(initialFee.amount) : '')
  const [error, setError] = useState('')
  const [invalidAmount, setInvalidAmount] = useState(false)
  const [saving, setSaving] = useState(false)
  const [repeat, setRepeat] = useState(false)
  const [schedule, setSchedule] = useState({
    frequency: 'monthly' as RecurringFrequency, interval: 1, mode: 'confirm' as RecurringMode,
    reminder: '1' as Reminder,
  })
  const canRepeat = !item && !recovery && !due
  const busy = useRef(false)
  const openingVersion = useRef(item?.updatedAt)
  const openingFeeVersion = useRef(linkedFee?.updatedAt)

  const sourceWallets = data.wallets.filter(wallet => (!wallet.archived || wallet.id === item?.walletId)
    && !(type === 'transfer' && savingsDeposit && wallet.id === toWalletId))
  const targetWallets = data.wallets.filter(wallet => (!wallet.archived || wallet.id === item?.toWalletId) && wallet.id !== (savingsDeposit && walletId === toWalletId ? '' : walletId))
  const eligibleCategories = data.categories.filter(category =>
    category.type === type && (!category.archived || category.id === item?.categoryId))
  const selectedWallet = sourceWallets.some(wallet => wallet.id === walletId) ? walletId : ''
  const selectedTarget = targetWallets.some(wallet => wallet.id === toWalletId) ? toWalletId : ''
  const selectedCategory = eligibleCategories.find(category => category.id === categoryId)
  const CategoryIcon = entryIcons[selectedCategory?.icon as keyof typeof entryIcons] ?? Tag

  function selectType(value: TransactionType) {
    setType(value)
    const recent = readRecent(uid, value)
    if (!item && recent.walletId) setWalletId(recent.walletId)
    setCategoryId(item?.type === value ? item.categoryId ?? '' : recent.categoryId ?? '')
    setError('')
    setInvalidAmount(false)
  }

  async function commit(change: LedgerChange, saved?: Transaction, after?: () => Promise<void>) {
    if (busy.current) return
    if (item && (item.updatedAt !== openingVersion.current || linkedFee?.updatedAt !== openingFeeVersion.current)) {
      setError(t('transactions.changed'))
      return
    }
    const issue = checkBalances(data.wallets, data.items, change)
    if (issue) {
      setError(t('transactions.insufficient', {
        wallet: data.wallets.find(wallet => wallet.id === issue.walletId)?.name ?? t('transactions.unknown'),
        date: formatDate(issue.date, i18n.language === 'en' ? 'en' : 'id', 'short'),
        amount: formatRupiah(issue.available < 0n ? 0n : issue.available),
      }))
      return
    }
    busy.current = true
    setSaving(true)
    setError('')
    try {
      await store.transactions.commit(data.revision, change)
      if (saved) writeRecent(uid, saved)
      if (recovery) store.transactions.dismissRejected(recovery.id)
      await after?.()
      if (savingsDeposit) navigate(savingsGoalPath(savingsDeposit), { replace: true })
      else navigate('/transactions', { replace: true, state: saved ? { month: saved.date.slice(0, 7), savedId: saved.id } : undefined })
    } catch {
      setError(t('manage.writeFailed'))
      busy.current = false
      setSaving(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const numeric = readWholeRupiah(amount)
    const feeAmount = type === 'transfer' ? readWholeRupiah(fee) : 0
    if (!Number.isSafeInteger(numeric) || numeric <= 0) {
      setInvalidAmount(true)
      return setError(t('transactions.invalidAmount'))
    }
    setInvalidAmount(false)
    if (!Number.isSafeInteger(feeAmount) || feeAmount < 0) return setError(t('transactions.invalidFee'))
    if (!selectedWallet) return setError(t('transactions.chooseWallet'))
    if (type === 'transfer' && !selectedTarget) return setError(t('transactions.chooseTarget'))
    if (type !== 'transfer' && !selectedCategory) return setError(t('transactions.chooseCategory'))
    const timestamp = transactionTimestamp()
    const ruleId = repeat && canRepeat ? crypto.randomUUID() : undefined
    const recurringId = ruleId ?? due?.rule.id ?? item?.recurringId
    const record: Transaction = {
      id: item?.id ?? due?.entry.id ?? crypto.randomUUID(),
      type, amount: numeric, walletId: selectedWallet,
      ...(type === 'transfer' ? { toWalletId: selectedTarget } : { categoryId: selectedCategory?.id }),
      date, note: note.trim(), ...(recurringId && { recurringId }),
      createdAt: item?.createdAt ?? timestamp, updatedAt: timestamp,
    }
    void commit(transactionChange(record, feeAmount, data.items), record, async () => {
      if (due) await store.recurringDue.remove(due.entry.id)
      if (ruleId) {
        const rule = ruleFromTransaction(record, schedule, ruleId)
        await store.recurring.create(rule)
        if (rule.remindDaysBefore !== undefined) void requestReminderPermission()
      }
    })
  }

  if (item?.balanceAdjustment) return <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
    <p className="font-semibold">{data.wallets.find(wallet => wallet.id === item.walletId)?.name ?? t('transactions.unknown')}</p>
    <p className="text-sm text-muted-foreground">{formatDate(item.date, i18n.language === 'en' ? 'en' : 'id', 'long')}</p>
    <p className="font-semibold tabular-nums">{item.type === 'income' ? '+' : '−'}{formatRupiah(item.amount)}</p>
    {item.note && <p className="break-words text-sm">{item.note}</p>}
    {error && <ValidationMessage>{error}</ValidationMessage>}
    <DeleteTransactionButton saving={saving} onDelete={() => void commit(removeTransaction(item.id, data.items))} />
  </section>

  return <>
    {sourceWallets.length === 0 && <p className="rounded-2xl border border-border bg-card p-4 text-sm">
      {t('transactions.noWallet')} <Link to="/more/wallets" className="font-semibold underline">{t('manage.title.wallets')}</Link>
    </p>}
    {fresh && <NaturalInput data={data} title={compact ? t(`transactions.types.${type}`) : undefined} apply={draft=>{
      if (draft.type === 'transfer') setCompact(false)
      if (draft.note) setShowNote(true)
      setType(draft.type)
      setAmount(formatRupiahInput(draft.amount))
      setCategoryId(draft.categoryId ?? '')
      setWalletId(draft.walletId ?? (draft.missing || draft.ambiguous || draft.type==='transfer' ? '' : readRecent(uid,draft.type).walletId ?? ''))
      setToWalletId(draft.toWalletId ?? '')
      setDate(draft.date)
      setNote(draft.note)
      setFee(draft.fee ? formatRupiahInput(draft.fee) : '')
      setInvalidAmount(false)
      setError('')
    }}/>}
    {!compact && !item && !recovery && !due && <ReceiptCapture autoScan={action==='scan'} key={uid} uid={uid} categories={data.categories} wallets={data.wallets} transactions={data.items}
      onApply={(draft, receiptType) => {
      setType(receiptType)
      if (draft.walletId) setWalletId(draft.walletId)
      setFee(receiptType === 'transfer' && draft.fee !== undefined ? formatRupiahInput(draft.fee) : '')
      setCategoryId(draft.categoryId ?? '')
      if (draft.amount !== undefined) setAmount(formatRupiahInput(draft.amount))
      if (draft.date) setDate(draft.date)
      const scannedNote = receiptNote(draft, count => t('receipt.moreItems', { count }))
      if (scannedNote) setNote(scannedNote)
      setInvalidAmount(false)
      setError('')
    }} />}
    {due && <p role="status" className="flex items-center gap-2.5 rounded-xl bg-primary-soft px-3.5 py-3 text-sm">
      <Repeat size={17} className="shrink-0 text-primary-ink" aria-hidden="true" />
      {t('recurring.confirming', { name: ruleName(due.rule, data.wallets, data.categories, t) })}
    </p>}
    <form onSubmit={submit} className={cn('flex min-w-0 flex-col', compact ? 'gap-2' : 'flex-1 gap-4')}>
      {!compact && <fieldset>
        <legend className="sr-only">{t('manage.type')}</legend>
        <div className="grid grid-cols-3 gap-1 rounded-[0.875rem] bg-muted p-1">
          {transactionTypes.map(option => <button key={option} type="button" aria-pressed={type === option}
            className="min-h-11 rounded-xl px-1 text-xs font-semibold text-muted-foreground outline-none aria-pressed:bg-card aria-pressed:text-primary-ink focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
            onClick={() => selectType(option)}>{t(`transactions.types.${option}`)}</button>)}
        </div>
      </fieldset>}

      <div className={cn('space-y-2', rupiahFieldClass, largeAmountClass, compact && '[&_label]:sr-only [&_input]:text-3xl', invalidAmount
        ? '[&_label+div]:border-destructive [&_label+div]:bg-destructive/12'
        : '[&_label+div]:border-primary-ink/40 [&_label+div]:bg-primary-soft')}>
        <RupiahInput label={t('transactions.amount')} value={amount} autoFocus={fresh && action!=='scan'} large onChange={value => {
          setAmount(value)
          if (invalidAmount) {
            setInvalidAmount(false)
            setError('')
          }
        }} />
        {invalidAmount && error && <ValidationMessage>{error}</ValidationMessage>}
      </div>

      <div className={compact ? 'grid grid-cols-2 gap-2 [&_label]:sr-only [&_button]:px-2' : 'contents'}>
        {type !== 'transfer' && <div className="space-y-1.5">
          <Label id="tx-category-label" className={labelClass}>{t('manage.title.categories')}</Label>
          {eligibleCategories.length ? <Popover.Root>
            <Popover.Trigger type="button" aria-labelledby="tx-category-label tx-category-value"
              className="flex min-h-[3.125rem] w-full items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2 text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <CategoryIcon size={17} className="shrink-0 text-muted-foreground" aria-hidden="true" />
              <span id="tx-category-value" className="min-w-0 flex-1 wrap-break-word">
                {selectedCategory ? getCategoryName(selectedCategory, t) : t('transactions.chooseCategory')}
              </span>
              <ChevronDown size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content aria-labelledby="tx-category-label" align="start" sideOffset={6}
                className="z-30 max-h-[min(18rem,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) overflow-y-auto rounded-2xl border border-border bg-popover p-1.5 shadow-md outline-none">
                {eligibleCategories.map(category => {
                  const Icon = entryIcons[category.icon as keyof typeof entryIcons] ?? Tag
                  return <Popover.Close key={category.id} type="button" aria-pressed={selectedCategory?.id === category.id}
                    className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted aria-pressed:bg-primary-soft aria-pressed:text-primary-ink"
                    onClick={() => setCategoryId(category.id)}>
                    <Icon size={17} className="shrink-0" aria-hidden="true" />
                    <span className="min-w-0 wrap-break-word">{getCategoryName(category, t)}</span>
                  </Popover.Close>
                })}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root> : <Link to="/more/categories" className="inline-flex min-h-11 items-center text-sm underline">{t('transactions.manageCategories')}</Link>}
        </div>}

        <div className="space-y-1.5">
          <Label htmlFor="tx-wallet" className={labelClass}>{t(type === 'income' ? 'transactions.target' : 'transactions.source')}</Label>
          <div className="relative">
            <Wallet className={fieldIconClass} aria-hidden="true" />
            <select id="tx-wallet" value={selectedWallet} className={transactionSelectClass}
              onChange={event => setWalletId(event.target.value)}>
              <option value="">{t('transactions.chooseWallet')}</option>
              {sourceWallets.map(wallet => <option value={wallet.id} key={wallet.id}>{wallet.name}</option>)}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-3.5 top-[18px] text-muted-foreground" aria-hidden="true" />
          </div>
        </div>
      </div>
      {type === 'transfer' && <>
        <div className="space-y-1.5">
          <Label htmlFor="tx-target" className={labelClass}>{t('transactions.target')}</Label>
          <div className="relative">
            <Landmark className={fieldIconClass} aria-hidden="true" />
            <select id="tx-target" value={selectedTarget} className={transactionSelectClass}
              onChange={event => setToWalletId(event.target.value)}>
              <option value="">{t('transactions.chooseTarget')}</option>
              {targetWallets.map(wallet => <option value={wallet.id} key={wallet.id}>{wallet.name}</option>)}
            </select>
            <ChevronDown size={14} className="pointer-events-none absolute right-3.5 top-[18px] text-muted-foreground" aria-hidden="true" />
          </div>
        </div>
        <div className={cn(rupiahFieldClass, '[&_label+div]:rounded-xl [&_label+div]:border-border [&_label+div]:bg-card [&_input]:h-12')}>
          <RupiahInput label={t('transactions.fee')} value={fee} onChange={setFee} />
        </div>
      </>}
      {(!compact || showDate) && <div className="min-w-0 space-y-1.5">
        <Label htmlFor="tx-date" className={labelClass}>{t('transactions.date')}</Label>
        <div className="relative">
          <CalendarDays className={fieldIconClass} aria-hidden="true" />
          <Input id="tx-date" type="date" min="0001-01-01" max="9999-12-31" required value={date} className={fieldClass}
            onChange={event => setDate(event.target.value)} />
        </div>
      </div>}
      {compact && <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-muted-foreground">
        {!showDate && <button type="button" className="inline-flex min-h-11 items-center gap-1" onClick={()=>setShowDate(true)}>
          <CalendarDays size={15} aria-hidden="true" />{date===localToday() ? t('quick.today') : formatDate(date,i18n.language==='en'?'en':'id','short')}
        </button>}
        {!showNote && <button type="button" className="inline-flex min-h-11 items-center gap-1" onClick={()=>setShowNote(true)}>
          <NotebookPen size={15} aria-hidden="true" />{t('transactions.note')}
        </button>}
        <button type="button" className="ml-auto min-h-11 font-semibold text-primary-ink" onClick={()=>setCompact(false)}>{t('quick.details')}</button>
      </div>}
      {(!compact || showNote) && <div className="space-y-1.5">
        <Label htmlFor="tx-note" className={labelClass}>{t('transactions.note')}</Label>
        <div className="relative">
          <NotebookPen className={fieldIconClass} aria-hidden="true" />
          <Input id="tx-note" value={note} maxLength={500} className={fieldClass} onChange={event => setNote(event.target.value)} />
        </div>
      </div>}
      {!compact && canRepeat && <div className="space-y-3 rounded-xl border border-border bg-card p-3.5">
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <Repeat size={17} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-sm font-semibold">{t('recurring.repeat')}</span>
          <input type="checkbox" role="switch" className="size-5 accent-primary" checked={repeat}
            onChange={event => setRepeat(event.target.checked)} />
        </label>
        {repeat && <ScheduleFields compact {...schedule} onChange={patch => setSchedule(current => ({ ...current, ...patch }))} />}
      </div>}
      {item && !item.balanceAdjustment && <Link className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-primary-ink underline"
        to={item.recurringId ? `/more/recurring/${encodeURIComponent(item.recurringId)}` : `/more/recurring/new?from=${encodeURIComponent(item.id)}`}>
        <Repeat size={16} aria-hidden="true" />{t(item.recurringId ? 'recurring.viewSchedule' : 'recurring.makeRecurring')}
      </Link>}
      {error && !invalidAmount && <ValidationMessage>{error}</ValidationMessage>}
      <div className={cn("flex flex-col gap-2", !compact && "mt-auto pt-3")}>
        <Button type="submit" disabled={saving || !sourceWallets.length} className="h-[3.25rem] w-full rounded-[1rem] font-semibold">
          {t(saving ? 'transactions.saving' : compact ? 'quick.save' : 'transactions.save')} {!compact && <Check size={17} aria-hidden="true" />}
        </Button>
        {item && <DeleteTransactionButton transfer={item.type === 'transfer'} saving={saving}
          onDelete={() => void commit(removeTransaction(item.id, data.items))} />}
      </div>
    </form>
  </>
}

export function AddTransactionPage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const {key:locationKey} = useLocation()
  const state = useLocation().state as { action?: string; recovery?: RejectedLedgerChange; due?: RecurringDue; savingsDeposit?: SavingsDeposit; goalName?: string } | null
  const recovery = state?.recovery
  const savingsDeposit = !id && !recovery && !state?.due ? state?.savingsDeposit : undefined
  const { data, failed, retry } = useTransactionData()
  const recurring = useRecurringData().data
  const dueRule = state?.due && recurring?.rules.find(rule => rule.id === state.due!.ruleId)
  // The occurrence may have been handled on another device since the list was shown.
  const dueEntry = state?.due && recurring?.dues.find(entry => entry.id === state.due!.id)
  const due = !id && dueEntry && dueRule ? { entry: dueEntry, rule: dueRule } : undefined
  const waitingForDue = Boolean(state?.due && !recurring)
  const item = data?.items.find(entry => entry.id === id && !entry.linkedTransferId)

  return <section className="mx-auto flex min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-lg flex-col gap-4 px-5 pt-3 pb-5 md:min-h-0 md:px-0">
    <Link to={savingsDeposit ? savingsGoalPath(savingsDeposit) : '/transactions'} className="inline-flex min-h-11 items-center gap-2.5 self-start text-xs font-medium text-muted-foreground hover:text-foreground">
      <ArrowLeft size={18} className="text-foreground" aria-hidden="true" />{savingsDeposit ? state?.goalName ?? t('goals.title') : t('page.transactions')}
    </Link>
    <header className={state?.action ? 'sr-only' : 'space-y-1.5'}>
      <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight">{t(item?.balanceAdjustment ? 'transactions.types.adjustment' : id ? 'transactions.edit' : 'page.addTransaction')}</h1>
      {!id && <p className="text-sm text-muted-foreground">{t('transactions.editorDescription')}</p>}
    </header>
    {!data || failed || waitingForDue ? <TransactionLoadState failed={failed} retry={retry} /> :
      id && !item ? <p role="status" className="rounded-xl border p-4">{t('transactions.missing')}</p> :
        <TransactionEditor key={recovery?.id ?? id ?? due?.entry.id ?? savingsDeposit?.goalId ?? locationKey} data={data} item={item} recovery={recovery} due={due} savingsDeposit={savingsDeposit} />}
  </section>
}
