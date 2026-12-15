import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Plus, Target } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { useStore } from '@/data/StoreProvider'
import type { SavingsGoal } from '@/data/types'
import { walletBalances } from '@/features/manage/walletBalance'
import { TransactionLoadState } from '@/features/transactions/TransactionLoadState'
import { useTransactionData } from '@/features/transactions/useTransactionData'
import { formatDate } from '@/lib/date'
import { entryIcons } from '@/lib/entryIcons'
import { formatRupiah } from '@/lib/money'
import { useLocalToday } from '@/lib/useLocalToday'
import { GoalEditor } from './GoalEditor'
import { goalProgress, measureGoal, suggestedDepositDate } from './goalProgress'

const listPath = '/budgets?tab=goals'

function useGoals() {
  const { goals: repo } = useStore()
  const transaction = useTransactionData()
  const [goals, setGoals] = useState<SavingsGoal[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => repo.subscribe(setGoals, () => setFailed(true)), [repo, attempt])
  return { goals, data: transaction.data, failed: failed || transaction.failed, retry: () => {
    setGoals(null)
    setFailed(false)
    setAttempt(value => value + 1)
    transaction.retry()
  } }
}

function GoalMeter({ goal, progress }: { goal: SavingsGoal; progress: ReturnType<typeof measureGoal> }) {
  const { t } = useTranslation()
  const { percent, saved, status } = progress
  return <div className="space-y-2">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <strong className="wrap-anywhere tabular-nums">{formatRupiah(saved)} <span className="text-sm font-normal text-muted-foreground">
        {t('goals.ofTarget', { amount: formatRupiah(goal.amount) })}
      </span></strong>
      <span className="rounded-lg bg-muted px-2 py-1 text-xs font-semibold">{t(`goals.status.${status}`)}</span>
    </div>
    <div role="progressbar" aria-label={t('goals.progress')} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
      className="h-2 overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
    </div>
    <p className="text-right text-xs font-medium text-muted-foreground">{percent}%</p>
  </div>
}

export function GoalsPage() {
  const { t } = useTranslation()
  const { goals, data, failed, retry } = useGoals()
  const today = useLocalToday()
  const balances = data && walletBalances(data.items, today)
  const sorted = goals?.slice().sort((a, b) =>
    Number(Boolean(a.completedAt)) - Number(Boolean(b.completedAt)) || b.startDate.localeCompare(a.startDate))

  return <section className="flex flex-col gap-4 px-5 py-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold tracking-tight">{t('goals.title')}</h1>
      {data && sorted && !failed && <Button asChild className="h-11 rounded-xl">
        <Link to="/goals/new"><Plus aria-hidden="true" />{t('goals.add')}</Link>
      </Button>}
    </header>
    {!data || !balances || !sorted || failed ? <TransactionLoadState failed={failed} retry={retry} /> :
      sorted.length === 0 ? <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        <Target className="mx-auto mb-3 size-8 text-primary-ink" aria-hidden="true" />{t('goals.empty')}
      </div> : <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{sorted.map(goal => {
        const Icon = Object.hasOwn(entryIcons, goal.icon) ? entryIcons[goal.icon as keyof typeof entryIcons] : Target
        const wallet = data.wallets.find(wallet => wallet.id === goal.walletId)
        return <li key={goal.id} className="relative min-w-0 space-y-3 rounded-2xl border bg-card p-4 focus-within:ring-2 focus-within:ring-ring">
          <Link to={`/goals/${encodeURIComponent(goal.id)}`}
            className="flex items-center gap-3 break-words font-bold after:absolute after:inset-0 focus-visible:outline-none">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-ink">
              <Icon className="size-5" aria-hidden="true" />
            </span>{goal.name}
          </Link>
          {wallet ? <GoalMeter goal={goal} progress={measureGoal(goal, BigInt(wallet.initialBalance) + (balances.get(wallet.id) ?? 0n), today)} />
            : <p className="text-sm text-muted-foreground">{t('goals.walletUnavailable')}</p>}
        </li>
      })}</ul>}
  </section>
}

export function GoalPage({ mode }: { mode: 'new' | 'edit' | 'detail' }) {
  const { t, i18n } = useTranslation()
  const { id } = useParams()
  const store = useStore()
  const navigate = useNavigate()
  const today = useLocalToday()
  const { goals, data, failed, retry } = useGoals()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const goal = goals?.find(item => item.id === id)
  const wallet = data?.wallets.find(item => item.id === goal?.walletId)
  const walletReady = wallet && !wallet.archived
  const goalPath = goal ? `/goals/${encodeURIComponent(goal.id)}` : listPath
  const progress = goal && wallet && data ? goalProgress(goal, wallet.initialBalance, data.items, today) : undefined
  const language = i18n.language.startsWith('en') ? 'en' : 'id'
  const title = mode === 'new' ? t('goals.add') : mode === 'edit' ? t('goals.edit') : goal?.name ?? t('goals.title')
  const availableWallets = data?.wallets.filter(item => item.type === 'savings' && !item.archived
    && !goals?.some(target => target.walletId === item.id)) ?? []
  const latestSalary = data?.items.filter(item => item.date <= today && item.type === 'income'
    && item.categoryId === 'default-salary' && !item.balanceAdjustment
    && data.wallets.some(source => source.id === item.walletId && source.id !== wallet?.id && !source.archived))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0]
  const suggestedAmount = progress?.monthly && progress.monthly <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(progress.monthly) : undefined

  async function change(action: 'complete' | 'delete') {
    if (!goal || busy) return
    setBusy(true)
    setError('')
    try {
      if (action === 'complete') await store.goals.update(goal, { completedAt: new Date().toISOString() })
      else {
        await store.goals.remove(goal)
        navigate(listPath, { replace: true })
      }
    } catch {
      setError(t(navigator.onLine ? 'manage.writeFailed' : 'goals.onlineRequired'))
    } finally {
      setBusy(false)
    }
  }

  return <section className="mx-auto flex max-w-lg flex-col gap-4 px-5 py-4 md:px-0">
    <Link to={mode === 'edit' ? goalPath : listPath} className="inline-flex min-h-11 items-center gap-2 self-start text-sm text-muted-foreground">
      <ArrowLeft className="size-4" aria-hidden="true" />{t('goals.title')}
    </Link>
    <h1 className="wrap-anywhere text-3xl font-bold tracking-tight">{title}</h1>
    {!data || !goals || failed ? <TransactionLoadState failed={failed} retry={retry} /> :
      mode === 'new' ? <GoalEditor balances={walletBalances(data.items, today)} wallets={availableWallets} today={today} /> :
        !goal ? <p role="status">{t('goals.missing')}</p> :
          mode === 'edit' && !goal.completedAt ? <GoalEditor key={goal.generation} goal={goal} balances={new Map()} wallets={[]} today={today} /> : <>
            {progress && wallet ? <>
              <div className="space-y-4 rounded-2xl border bg-card p-4">
                <GoalMeter goal={goal} progress={progress} />
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-muted-foreground">{t('goals.wallet')}</dt><dd className="wrap-anywhere font-semibold">{wallet.name}</dd></div>
                  {goal.deadline && <div><dt className="text-muted-foreground">{t('goals.deadline')}</dt><dd className="font-semibold">{formatDate(goal.deadline, language, 'short')}</dd></div>}
                  {!goal.completedAt && progress.monthly !== undefined && <div><dt className="text-muted-foreground">{t('goals.monthly')}</dt><dd className="wrap-anywhere font-semibold">{formatRupiah(progress.monthly)}</dd></div>}
                  {!goal.completedAt && progress.remaining > 0n && <div><dt className="text-muted-foreground">{t('goals.estimate')}</dt>
                    <dd className="font-semibold">{progress.estimate ? formatDate(progress.estimate, language, 'short') : t('goals.noEstimate')}</dd></div>}
                </dl>
                {progress.status === 'behind' && <p className="text-sm text-expense-ink">{t('goals.shortfall', { amount: formatRupiah(progress.shortfall) })}</p>}
                {progress.status === 'reached' && <p className="font-semibold text-income-ink">{t('goals.reached')}</p>}
              </div>
              {!goal.completedAt && walletReady && <div className="flex flex-wrap gap-2">
                <Button asChild className="h-11 flex-1">
                  <Link to="/transactions/new" state={{ goalName: goal.name, savingsDeposit: { goalId: goal.id, walletId: wallet.id } }}>{t('goals.deposit')}</Link>
                </Button>
                <Button asChild variant="outline" className="h-11 flex-1">
                  <Link to="/more/recurring/new" state={{ goalName: goal.name, savingsDeposit: {
                    goalId: goal.id, walletId: wallet.id, amount: suggestedAmount, sourceId: latestSalary?.walletId,
                    startDate: suggestedDepositDate(today, latestSalary?.date),
                  } }}>{t('goals.recurringDeposit')}</Link>
                </Button>
              </div>}
              <section className="space-y-2">
                <h2 className="text-lg font-bold">{t('goals.history')}</h2>
                {progress.history.length ? <ul className="divide-y rounded-2xl border bg-card px-3">
                  {progress.history.map(({ item, delta }) => {
                    const incoming = delta > 0n
                    const Icon = incoming ? ArrowDownLeft : ArrowUpRight
                    return <li key={item.id}>
                      <Link state={{ from: true }} to={`/transactions/${encodeURIComponent(item.id)}/edit`}
                        className="flex min-h-12 items-center gap-3 py-2 text-sm">
                        <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{t(incoming ? 'goals.depositEntry' : 'goals.withdrawal')}</span>
                          <span className="text-xs text-muted-foreground">{formatDate(item.date, language, 'short')}</span>
                        </span>
                        <span className="max-w-[50%] wrap-anywhere text-right font-semibold tabular-nums">{incoming ? '+' : ''}{formatRupiah(delta)}</span>
                      </Link>
                    </li>
                  })}
                </ul> : <p className="text-sm text-muted-foreground">{t('goals.noHistory')}</p>}
              </section>
            </> : <p className="text-sm text-muted-foreground">{t('goals.walletUnavailable')}</p>}
            <div className="flex flex-wrap gap-2">
              {!goal.completedAt && <Button variant="outline" asChild className="h-11">
                <Link to={`${goalPath}/edit`}>{t(progress?.status === 'reached' ? 'goals.raise' : 'goals.edit')}</Link>
              </Button>}
              {progress?.status === 'reached' && <Button type="button" className="h-11" disabled={busy} onClick={() => void change('complete')}>{t('goals.complete')}</Button>}
              <AlertDialog>
                <AlertDialogTrigger asChild><Button type="button" variant="ghost" className="h-11 text-destructive" disabled={busy}>{t('goals.delete')}</Button></AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader><AlertDialogTitle>{t('goals.delete')}</AlertDialogTitle>
                    <AlertDialogDescription>{t('goals.deleteBody')}</AlertDialogDescription></AlertDialogHeader>
                  <AlertDialogFooter><AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                    <AlertDialogAction onClick={() => void change('delete')}>{t('transactions.confirmDelete')}</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </>}
  </section>
}
