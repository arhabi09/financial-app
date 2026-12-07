import { ArrowLeft, Tag } from 'lucide-react'
import { useId, useRef, useState, type ClipboardEvent, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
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
import type { Transaction, TransactionType } from '@/data/types'
import { formatDate, localToday } from '@/lib/date'
import { entryIcons } from '@/lib/entryIcons'
import { formatRupiah } from '@/lib/money'
import { checkBalances, removeTransaction, transactionChange } from './ledger'
import { transactionSelectClass, transactionTypes } from './transactionFields'
import { TransactionLoadState } from './TransactionLoadState'
import { useTransactionData, type TransactionData } from './useTransactionData'

const digits = new Intl.NumberFormat('id-ID')

function readAmount(input: string): number {
  const value = input.trim().replace(/^Rp\s*/i, '')
  if (!value) return 0
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,0+)?$/.test(value)) return NaN
  return Number(value.split(',')[0].replaceAll('.', ''))
}

function RupiahInput({ label, value, onChange, large }: {
  label: string
  value: string
  onChange(value: string): void
  large?: boolean
}) {
  const id = useId()
  function update(value: string) {
    // When deleting a digit, a separator may be temporarily left at the end.
    const numeric = /^\d[\d.]*$/.test(value) ? Number(value.replaceAll('.', '')) : readAmount(value)
    onChange(value.trim() && Number.isSafeInteger(numeric) ? digits.format(numeric) : value)
  }
  function paste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault()
    const { selectionStart, selectionEnd } = event.currentTarget
    const text = event.clipboardData.getData('text').trim()
    const next = value.slice(0, selectionStart ?? 0) + text + value.slice(selectionEnd ?? value.length)
    const numeric = readAmount(next)
    onChange(next && Number.isSafeInteger(numeric) ? digits.format(numeric) : next)
  }
  return <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <div className="flex items-center gap-2">
      <span className="text-muted-foreground" aria-hidden="true">Rp</span>
      <Input id={id} inputMode="numeric" autoComplete="off" placeholder="0"
        value={value} onChange={event => update(event.target.value)} onPaste={paste}
        className={large ? 'h-14 text-2xl tabular-nums md:text-2xl' : 'h-11 tabular-nums'} />
    </div>
  </div>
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

function TransactionEditor({ data, item, recovery }: {
  data: TransactionData
  item?: Transaction
  recovery?: RejectedLedgerChange
}) {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const uid = user?.uid ?? ''
  const store = useStore()
  const navigate = useNavigate()
  const proposed = recovery?.change.put.find(entry => !entry.linkedTransferId)
  const initial = proposed ?? item
  const [type, setType] = useState<TransactionType>(initial?.type ?? 'expense')
  const [amount, setAmount] = useState(initial ? digits.format(initial.amount) : '')
  const [walletId, setWalletId] = useState(initial?.walletId ?? readRecent(uid, type).walletId ?? '')
  const [toWalletId, setToWalletId] = useState(initial?.toWalletId ?? '')
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? readRecent(uid, type).categoryId ?? '')
  const [date, setDate] = useState(initial?.date ?? localToday())
  const [note, setNote] = useState(initial?.note ?? '')
  const linkedFee = item && data.items.find(entry => entry.linkedTransferId === item.id)
  const initialFee = proposed
    ? recovery?.change.put.find(entry => entry.linkedTransferId === proposed.id)
    : linkedFee
  const [fee, setFee] = useState(initialFee ? digits.format(initialFee.amount) : '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const openingVersion = useRef(item?.updatedAt)
  const openingFeeVersion = useRef(linkedFee?.updatedAt)

  const sourceWallets = data.wallets.filter(wallet => !wallet.archived || wallet.id === item?.walletId)
  const targetWallets = data.wallets.filter(wallet => (!wallet.archived || wallet.id === item?.toWalletId) && wallet.id !== walletId)
  const eligibleCategories = data.categories.filter(category =>
    category.type === type && (!category.archived || category.id === item?.categoryId))
  const selectedWallet = sourceWallets.some(wallet => wallet.id === walletId) ? walletId : ''
  const selectedTarget = targetWallets.some(wallet => wallet.id === toWalletId) ? toWalletId : ''
  const selectedCategory = eligibleCategories.some(category => category.id === categoryId) ? categoryId : ''

  function selectType(value: TransactionType) {
    setType(value)
    const recent = readRecent(uid, value)
    if (!item && recent.walletId) setWalletId(recent.walletId)
    setCategoryId(item?.type === value ? item.categoryId ?? '' : recent.categoryId ?? '')
    setError('')
  }

  async function commit(change: LedgerChange, saved?: Transaction) {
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
      navigate('/transactions', { replace: true, state: saved ? { month: saved.date.slice(0, 7) } : undefined })
    } catch {
      setError(t('manage.writeFailed'))
      busy.current = false
      setSaving(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const numeric = readAmount(amount)
    const feeAmount = type === 'transfer' ? readAmount(fee) : 0
    if (!Number.isSafeInteger(numeric) || numeric <= 0) return setError(t('transactions.invalidAmount'))
    if (!Number.isSafeInteger(feeAmount) || feeAmount < 0) return setError(t('transactions.invalidFee'))
    if (!selectedWallet) return setError(t('transactions.chooseWallet'))
    if (type === 'transfer' && !selectedTarget) return setError(t('transactions.chooseTarget'))
    if (type !== 'transfer' && !selectedCategory) return setError(t('transactions.chooseCategory'))
    const timestamp = new Date().toISOString()
    const record: Transaction = {
      id: item?.id ?? crypto.randomUUID(),
      type, amount: numeric, walletId: selectedWallet,
      ...(type === 'transfer' ? { toWalletId: selectedTarget } : { categoryId: selectedCategory }),
      date, note: note.trim(), createdAt: item?.createdAt ?? timestamp, updatedAt: timestamp,
    }
    void commit(transactionChange(record, feeAmount, data.items), record)
  }

  return <>
    {sourceWallets.length === 0 && <p className="rounded-lg border p-4 text-sm">
      {t('transactions.noWallet')} <Link to="/more/wallets" className="font-semibold underline">{t('manage.title.wallets')}</Link>
    </p>}
    <form onSubmit={submit} className="space-y-5 rounded-xl border bg-card p-4 sm:p-6">
      <fieldset>
        <legend className="sr-only">{t('manage.type')}</legend>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
          {transactionTypes.map(option => <button key={option} type="button" aria-pressed={type === option}
            className="min-h-11 rounded-md px-1 text-xs font-medium sm:text-sm aria-pressed:bg-background aria-pressed:shadow-sm"
            onClick={() => selectType(option)}>{t(`transactions.types.${option}`)}</button>)}
        </div>
      </fieldset>
      <RupiahInput label={t('transactions.amount')} value={amount} onChange={setAmount} large />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="tx-wallet">{t(type === 'income' ? 'transactions.target' : 'transactions.source')}</Label>
          <select id="tx-wallet" value={selectedWallet} className={transactionSelectClass}
            onChange={event => setWalletId(event.target.value)}>
            <option value="">{t('transactions.chooseWallet')}</option>
            {sourceWallets.map(wallet => <option value={wallet.id} key={wallet.id}>{wallet.name}</option>)}
          </select>
        </div>
        {type === 'transfer' && <div className="space-y-2">
          <Label htmlFor="tx-target">{t('transactions.target')}</Label>
          <select id="tx-target" value={selectedTarget} className={transactionSelectClass}
            onChange={event => setToWalletId(event.target.value)}>
            <option value="">{t('transactions.chooseTarget')}</option>
            {targetWallets.map(wallet => <option value={wallet.id} key={wallet.id}>{wallet.name}</option>)}
          </select>
        </div>}
        <div className="min-w-0 space-y-2">
          <Label htmlFor="tx-date">{t('transactions.date')}</Label>
          <Input id="tx-date" type="date" min="0001-01-01" max="9999-12-31" required value={date} className="h-11"
            onChange={event => setDate(event.target.value)} />
        </div>
        {type === 'transfer' && <RupiahInput label={t('transactions.fee')} value={fee} onChange={setFee} />}
      </div>
      {type !== 'transfer' && <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t('manage.title.categories')}</legend>
        {eligibleCategories.length ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {eligibleCategories.map(category => {
            const Icon = entryIcons[category.icon as keyof typeof entryIcons] ?? Tag
            return <button key={category.id} type="button" aria-pressed={selectedCategory === category.id}
              className="flex min-h-11 items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-sm aria-pressed:border-primary aria-pressed:bg-accent"
              onClick={() => setCategoryId(category.id)}>
              <Icon size={17} className="shrink-0" style={{ color: category.color }} aria-hidden="true" />
              <span className="min-w-0 break-words">{getCategoryName(category, t)}</span>
            </button>
          })}
        </div> : <Link to="/more/categories" className="text-sm underline">{t('transactions.manageCategories')}</Link>}
      </fieldset>}
      <div className="space-y-2">
        <Label htmlFor="tx-note">{t('transactions.note')}</Label>
        <Input id="tx-note" value={note} maxLength={500} className="h-11" onChange={event => setNote(event.target.value)} />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving || !sourceWallets.length} className="h-11">{t('transactions.save')}</Button>
        {item && <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button type="button" variant="outline" disabled={saving} className="h-11 text-destructive">{t('transactions.delete')}</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('transactions.deleteTitle')}</AlertDialogTitle>
              <AlertDialogDescription>{t(item.type === 'transfer' ? 'transactions.deleteTransfer' : 'transactions.deleteBody')}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
              <AlertDialogAction onClick={() => void commit(removeTransaction(item.id, data.items))}>{t('transactions.confirmDelete')}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>}
      </div>
    </form>
  </>
}

export function AddTransactionPage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const recovery = useLocation().state?.recovery as RejectedLedgerChange | undefined
  const { data, failed, retry } = useTransactionData()
  const item = data?.items.find(entry => entry.id === id && !entry.linkedTransferId)

  return <section className="mx-auto max-w-3xl space-y-4 p-4">
    <Link to="/transactions" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft size={16} aria-hidden="true" />{t('page.transactions')}
    </Link>
    <h1 className="text-2xl font-semibold">{t(id ? 'transactions.edit' : 'page.addTransaction')}</h1>
    {!data || failed ? <TransactionLoadState failed={failed} retry={retry} /> :
      id && !item ? <p role="status" className="rounded-xl border p-4">{t('transactions.missing')}</p> :
        <TransactionEditor key={recovery?.id ?? id ?? 'new'} data={data} item={item} recovery={recovery} />}
  </section>
}
