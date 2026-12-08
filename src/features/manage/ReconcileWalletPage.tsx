import { ArrowLeft } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RupiahInput } from '@/components/ui/rupiah-input'
import { useStore } from '@/data/StoreProvider'
import type { BalanceAdjustment, Wallet } from '@/data/types'
import { checkBalances } from '@/features/transactions/ledger'
import { TransactionLoadState } from '@/features/transactions/TransactionLoadState'
import { useTransactionData, type TransactionData } from '@/features/transactions/useTransactionData'
import { formatDate } from '@/lib/date'
import { formatRupiah, readWholeRupiah } from '@/lib/money'
import { useLocalToday } from '@/lib/useLocalToday'
import { walletBalances } from './walletBalance'

const maxRupiah = BigInt(Number.MAX_SAFE_INTEGER)

function newAdjustment(draft: BalanceAdjustment): BalanceAdjustment {
  const timestamp = new Date().toISOString()
  return { ...draft, id: crypto.randomUUID(), createdAt: timestamp, updatedAt: timestamp }
}

function ReconciliationForm({ wallet, data }: { wallet: Wallet; data: TransactionData }) {
  const { t, i18n } = useTranslation()
  const store = useStore()
  const today = useLocalToday()
  const date = formatDate(today, i18n.language === 'en' ? 'en' : 'id', 'long')
  const [input, setInput] = useState('')
  const [note, setNote] = useState('')
  const [pending, setPending] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<{ balance: number; date: string } | null>(null)
  const busy = useRef(false)

  useEffect(() => store.subscribePending(setPending), [store])

  const balance = BigInt(wallet.initialBalance) + (walletBalances(data.items, today).get(wallet.id) ?? 0n)
  const actual = input.trim() ? readWholeRupiah(input) : NaN
  const valid = Number.isSafeInteger(actual) && actual >= 0
  const difference = valid ? BigInt(actual) - balance : null
  const amount = difference === null ? 0n : difference < 0n ? -difference : difference
  const adjustment: BalanceAdjustment | null = difference !== null && amount > 0n && amount <= maxRupiah ? {
    id: '', walletId: wallet.id, balanceAdjustment: true,
    type: difference > 0n ? 'income' : 'expense', amount: Number(amount), date: today,
    note: note.trim(), createdAt: '', updatedAt: '',
  } : null
  const issue = adjustment && checkBalances([wallet], data.items, { put: [adjustment], remove: [] })
  const waiting = pending || data.pendingIds.size > 0

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!adjustment || issue || waiting || busy.current) return
    busy.current = true
    setSaving(true)
    setError('')
    try {
      await store.reconcileWallet(data.revision, wallet.initialBalance, newAdjustment(adjustment))
      setSaved({ balance: actual, date: today })
    } catch (failure) {
      setError(failure instanceof Error && failure.message === 'reconcile-stale' ? 'reconcile.changed' : 'reconcile.failed')
    } finally {
      setSaving(false)
      busy.current = false
    }
  }

  if (saved) return <section className="space-y-3 rounded-xl border bg-card p-4">
    <p role="status" className="font-semibold">{t('reconcile.saved')}</p>
    <p className="text-lg font-semibold tabular-nums">{formatRupiah(saved.balance)}</p>
    <Button asChild variant="outline" className="h-11">
      <Link to="/transactions" state={{ month: saved.date.slice(0, 7) }}>{t('reconcile.history')}</Link>
    </Button>
  </section>

  return <form onSubmit={event => void submit(event)} className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
    <div className="space-y-1">
      <h2 className="break-words font-semibold">{wallet.name}</h2>
      <p className="text-sm text-muted-foreground">{date}</p>
    </div>
    <dl className="space-y-1 rounded-lg bg-muted p-3">
      <dt className="text-sm">{t('reconcile.appBalance')}</dt>
      <dd className="break-words text-lg font-semibold tabular-nums">{formatRupiah(balance)}</dd>
    </dl>
    <RupiahInput label={t('reconcile.actualBalance')} value={input} onChange={value => {
      setInput(value)
      setError('')
    }} large />
    <div aria-live="polite">
      {difference === 0n && <p>{t('reconcile.matches')}</p>}
      {difference !== null && difference !== 0n && <dl className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border p-3">
        <dt>{t('reconcile.difference')}</dt>
        <dd className="break-all font-semibold tabular-nums">{difference > 0n ? '+' : '−'}{formatRupiah(amount)}</dd>
      </dl>}
    </div>
    {adjustment && <div className="space-y-2">
      <Label htmlFor="adjustment-note">{t('transactions.note')}</Label>
      <Input id="adjustment-note" value={note} maxLength={500} className="h-11" onChange={event => setNote(event.target.value)} />
    </div>}
    {input.trim() && !valid && <p role="alert" className="text-sm text-destructive">{t('reconcile.invalid')}</p>}
    {amount > maxRupiah && <p role="alert" className="text-sm text-destructive">{t('reconcile.tooLarge')}</p>}
    {issue && <p role="alert" className="text-sm text-destructive">{t('reconcile.negative', {
      wallet: wallet.name, date: formatDate(issue.date, i18n.language === 'en' ? 'en' : 'id', 'short'),
    })}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
    {waiting && !saving && <p role="status" className="text-sm">{t('reconcile.pending')}</p>}
    <Button type="submit" className="h-11 w-full sm:w-auto" disabled={!adjustment || !!issue || waiting || saving}>
      {t(saving ? 'reconcile.saving' : 'reconcile.save')}
    </Button>
  </form>
}

export function ReconcileWalletPage() {
  const { id } = useParams()
  const { t } = useTranslation()
  const { data, failed, retry } = useTransactionData()
  const wallet = data?.wallets.find(item => item.id === id && !item.archived)

  return <section className="mx-auto max-w-xl space-y-4 p-4">
    <Link to="/more/wallets" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft size={16} aria-hidden="true" />{t('manage.title.wallets')}
    </Link>
    <h1 className="text-2xl font-semibold">{t('reconcile.title')}</h1>
    {!data || failed ? <TransactionLoadState failed={failed} retry={retry} /> :
      wallet ? <ReconciliationForm key={wallet.id} wallet={wallet} data={data} /> :
        <p role="status" className="rounded-xl border p-4">{t('reconcile.unavailable')}</p>}
  </section>
}
