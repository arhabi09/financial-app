import { useDraftGuard } from '@/app/useDraftGuard'
import { ArrowLeft, ArrowRight, Check, CircleAlert, CircleCheck, Info } from 'lucide-react'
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
import { EntryGlyph } from './EntryGlyph'
import { walletBalances } from './walletBalance'

const maxRupiah = BigInt(Number.MAX_SAFE_INTEGER)
const walletPath = '/wallets'
const backClass = 'inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground'
const titleClass = 'text-[1.875rem] leading-tight font-bold tracking-tight focus:outline-none'
const actionClass = 'min-h-[3.25rem] w-full rounded-xl font-semibold'
const balanceRow = 'flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 [&_dt]:text-muted-foreground [&_dd]:break-all [&_dd]:text-right [&_dd]:tabular-nums'

interface Review {
  revision: TransactionData['revision']
  opening: number
  date: string
  balance: bigint
}

function newAdjustment(draft: BalanceAdjustment): BalanceAdjustment {
  const timestamp = new Date().toISOString()
  return { ...draft, id: crypto.randomUUID(), createdAt: timestamp, updatedAt: timestamp }
}

function signedBalance(amount: bigint) {
  const sign = amount === 0n ? '' : amount > 0n ? '+' : '−'
  return sign + formatRupiah(amount < 0n ? -amount : amount)
}

function ReconciliationForm({ wallet, data }: { wallet: Wallet; data: TransactionData }) {
  const { t, i18n } = useTranslation()
  const store = useStore()
  const today = useLocalToday()
  const locale = i18n.language === 'en' ? 'en' : 'id'
  const [input, setInput] = useState('')
  const [note, setNote] = useState('')
  const [pending, setPending] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [attempted, setAttempted] = useState(false)
  const [review, setReview] = useState<Review | null>(null)
  const [saved, setSaved] = useState<{ actual: number; previous: bigint; difference: bigint; date: string } | null>(null)
  const busy = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const release = useDraftGuard([input, note])
  const editingBalance = useRef(false)

  useEffect(() => store.subscribePending(setPending), [store])

  const balance = BigInt(wallet.initialBalance) + (walletBalances(data.items, today).get(wallet.id) ?? 0n)
  const actual = input.trim() ? readWholeRupiah(input) : NaN
  const valid = Number.isSafeInteger(actual) && actual >= 0
  const invalid = !valid && (attempted || Boolean(input.trim()))
  const difference = valid ? BigInt(actual) - balance : null
  const amount = difference === null ? 0n : difference < 0n ? -difference : difference
  const adjustment: BalanceAdjustment | null = difference !== null && amount > 0n && amount <= maxRupiah ? {
    id: '', walletId: wallet.id, balanceAdjustment: true,
    type: difference > 0n ? 'income' : 'expense', amount: Number(amount), date: today,
    note: note.trim(), createdAt: '', updatedAt: '',
  } : null
  const issue = adjustment && checkBalances([wallet], data.items, { put: [adjustment], remove: [] })
  const waiting = pending || data.pendingIds.size > 0
  const stale = review !== null && (review.revision !== data.revision ||
    review.opening !== wallet.initialBalance || review.date !== today)
  const reviewing = review !== null && (!stale || saving)
  const comparisonBalance = reviewing ? review.balance : balance
  const comparisonDifference = valid ? BigInt(actual) - comparisonBalance : null

  useEffect(() => {
    if (reviewing || saved || editingBalance.current) heading.current?.focus()
  }, [reviewing, saved])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return
    if (!reviewing) {
      setAttempted(true)
      if (!adjustment || issue || waiting) return
      editingBalance.current = true
      setError('')
      setReview({ revision: data.revision, opening: wallet.initialBalance, date: today, balance })
      return
    }

    if (!review || stale || difference === null || !adjustment || issue || waiting) return
    busy.current = true
    setSaving(true)
    setError('')
    try {
      await store.reconcileWallet(review.revision, review.opening, newAdjustment(adjustment))
      release()
      setSaved({ actual, previous: balance, difference, date: today })
    } catch (failure) {
      if (failure instanceof Error && failure.message === 'reconcile-stale') {
        setReview(null)
        setError('reconcile.changed')
      } else {
        setError('reconcile.failed')
      }
    } finally {
      setSaving(false)
      busy.current = false
    }
  }

  if (saved) return <>
    <Link to={walletPath} className={backClass}>
      <ArrowLeft size={18} aria-hidden="true" />{t('manage.title.wallets')}
    </Link>
    <div className="space-y-4 pt-8 text-center sm:pt-12">
      <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-income-soft text-income-ink">
        <Check size={26} aria-hidden="true" />
      </div>
      <h1 ref={heading} tabIndex={-1} className={titleClass}>{t('reconcile.saved')}</h1>
    </div>
    <div className="rounded-2xl border bg-card p-4">
      <p className="text-center text-sm text-muted-foreground">{t('reconcile.current', { name: wallet.name })}</p>
      <p className="mt-1 text-center text-3xl tracking-tight tabular-nums">{formatRupiah(saved.actual)}</p>
      <dl className="mt-4 space-y-2 border-t pt-3 text-sm">
        <div className={balanceRow}><dt>{t('reconcile.previous')}</dt><dd>{formatRupiah(saved.previous)}</dd></div>
        <div className={balanceRow}><dt>{t('reconcile.difference')}</dt>
          <dd className={saved.difference < 0n ? 'text-destructive' : 'text-income-ink'}>{signedBalance(saved.difference)}</dd>
        </div>
      </dl>
    </div>
    <div className="sticky bottom-[env(safe-area-inset-bottom)] z-10 mt-auto space-y-2 bg-background pt-2 pb-3 md:static md:pb-0">
      <Button asChild variant="ghost" className="min-h-11 w-full rounded-xl">
        <Link to="/transactions" state={{ month: saved.date.slice(0, 7) }}>{t('reconcile.history')}</Link>
      </Button>
      <Button asChild className={actionClass}>
        <Link to={walletPath}>{t('reconcile.backToWallets')}<ArrowRight aria-hidden="true" /></Link>
      </Button>
    </div>
  </>

  return <form onSubmit={event => void submit(event)} className="flex flex-1 flex-col gap-4">
    <div>
      {reviewing ? <button type="button" disabled={saving} className={backClass} onClick={() => { setReview(null); setError('') }}>
        <ArrowLeft size={18} aria-hidden="true" />{t('reconcile.title')}
      </button> : <Link to={walletPath} className={backClass}>
        <ArrowLeft size={18} aria-hidden="true" />{t('manage.title.wallets')}
      </Link>}
    </div>
    <header className="space-y-1">
      <h1 ref={heading} tabIndex={-1} className={titleClass}>{t(reviewing ? 'reconcile.review' : 'reconcile.title')}</h1>
      <p className="text-sm text-muted-foreground">{t(reviewing ? 'reconcile.reviewHint' : 'reconcile.description')}</p>
    </header>
    <div className="flex items-center gap-3 rounded-2xl border bg-card p-3">
      <EntryGlyph {...wallet} />
      <div className="min-w-0">
        <h2 className="break-words font-semibold">{wallet.name}</h2>
        <p className="text-sm text-muted-foreground">{t('settings.personalSpace')} · {formatDate(today, locale, 'long')}</p>
      </div>
    </div>
    {!reviewing && <div className={`[&_[data-slot=input]]:min-w-0 [&_[data-slot=input]]:border-0 [&_[data-slot=input]]:bg-transparent [&_[data-slot=input]]:px-0 [&_[data-slot=input]]:shadow-none [&_[data-slot=input]]:ring-0 [&>div>div]:rounded-2xl [&>div>div]:border [&>div>div]:px-4 [&>div>div]:focus-within:ring-2 ${invalid
      ? '[&>div>div]:border-destructive [&>div>div]:bg-destructive/10 [&>div>div]:focus-within:ring-destructive/40'
      : '[&>div>div]:border-primary/35 [&>div>div]:bg-primary-soft [&>div>div]:focus-within:ring-primary/40'}`}>
      <RupiahInput label={t('reconcile.actualBalance')} value={input} large onChange={value => {
        setInput(value)
        setError('')
        setReview(null)
      }} />
    </div>}
    {invalid && <p role="alert" className="flex items-start gap-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
      <CircleAlert size={18} className="shrink-0" aria-hidden="true" />{t(input.trim() ? 'reconcile.invalid' : 'reconcile.required')}
    </p>}
    {!invalid && <section className={`space-y-3 rounded-2xl border p-4 ${comparisonDifference === 0n ? 'bg-income-soft' : 'bg-card'}`}>
      <h2 className="font-semibold">{t('reconcile.comparison')}</h2>
      <dl className="space-y-2 text-sm">
        <div className={balanceRow}><dt>{t('reconcile.appBalance')}</dt><dd>{formatRupiah(comparisonBalance)}</dd></div>
        {comparisonDifference !== null && <>
          <div className={balanceRow}><dt>{t('reconcile.actualBalance')}</dt><dd>{formatRupiah(actual)}</dd></div>
          <div className={`${balanceRow} border-t pt-2`}><dt>{t('reconcile.difference')}</dt>
            <dd className={comparisonDifference < 0n ? 'font-semibold text-destructive' : 'font-semibold text-income-ink'}>{signedBalance(comparisonDifference)}</dd>
          </div>
        </>}
      </dl>
      {reviewing && note.trim() && <p className="break-words border-t pt-2 text-sm"><span className="text-muted-foreground">{t('transactions.note')} · </span>{note.trim()}</p>}
    </section>}
    {comparisonDifference === 0n && <p role="status" className="flex items-center gap-2 rounded-xl bg-income-soft p-3 text-sm text-income-ink">
      <CircleCheck size={18} className="shrink-0" aria-hidden="true" />{t('reconcile.matches')}
    </p>}
    {reviewing && <p className="flex items-start gap-2 rounded-xl bg-primary-soft p-3 text-sm text-primary-ink">
      <Info size={18} className="shrink-0" aria-hidden="true" />{t('reconcile.effect')}
    </p>}
    {!reviewing && adjustment && <div className="space-y-2">
      <Label htmlFor="adjustment-note">{t('transactions.note')}</Label>
      <Input id="adjustment-note" value={note} maxLength={500} className="h-11 rounded-xl bg-card" onChange={event => setNote(event.target.value)} />
    </div>}
    {amount > maxRupiah && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{t('reconcile.tooLarge')}</p>}
    {issue && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{t('reconcile.negative', {
      wallet: wallet.name, date: formatDate(issue.date, locale, 'short'),
    })}</p>}
    {(error || (stale && !saving)) && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{t(stale ? 'reconcile.changed' : error)}</p>}
    {waiting && !saving && <p role="status" className="rounded-xl bg-primary-soft p-3 text-sm text-primary-ink">{t('reconcile.pending')}</p>}
    <div className="sticky bottom-[env(safe-area-inset-bottom)] z-10 mt-auto bg-background pt-2 pb-3 md:static md:pb-0">
      {!reviewing && difference === 0n ? <Button asChild className={actionClass}>
        <Link to={walletPath}>{t('reconcile.finish')}<Check aria-hidden="true" /></Link>
      </Button> : <Button type="submit" className={actionClass} disabled={Boolean(issue) || amount > maxRupiah || waiting || saving}>
        {t(saving ? 'reconcile.saving' : reviewing ? 'reconcile.save' : 'reconcile.review')}
        {reviewing ? <Check aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
      </Button>}
    </div>
  </form>
}

export function ReconcileWalletPage() {
  const { id } = useParams()
  const { t } = useTranslation()
  const { data, failed, retry } = useTransactionData()
  const wallet = data?.wallets.find(item => item.id === id && !item.archived)

  return <section className="mx-auto flex min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-xl flex-col gap-4 px-5 py-4 md:min-h-[min(46rem,calc(100dvh-4rem))]">
    {data && !failed && wallet ? <ReconciliationForm key={wallet.id} wallet={wallet} data={data} /> : <>
      <div><Link to={walletPath} className={backClass}>
        <ArrowLeft size={18} aria-hidden="true" />{t('manage.title.wallets')}
      </Link></div>
      <h1 className={titleClass}>{t('reconcile.title')}</h1>
      {!data || failed ? <TransactionLoadState failed={failed} retry={retry} /> :
        <p role="status" className="rounded-2xl border bg-card p-4">{t('reconcile.unavailable')}</p>}
    </>}
  </section>
}
