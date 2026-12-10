import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RupiahInput } from '@/components/ui/rupiah-input'
import { useStore } from '@/data/StoreProvider'
import type { SavingsGoalPatch } from '@/data/store'
import type { SavingsGoal, Wallet } from '@/data/types'
import { entryIcons } from '@/lib/entryIcons'
import { formatRupiahInput, readWholeRupiah } from '@/lib/money'
import { cn } from '@/lib/utils'

const selectClass = 'h-11 w-full rounded-xl border bg-card px-3 text-base'
const defaultIcon = 'wallet'

export function GoalEditor({ goal, wallets, today }: { goal?: SavingsGoal; wallets: Wallet[]; today: string }) {
  const { t } = useTranslation()
  const store = useStore()
  const navigate = useNavigate()
  const [original] = useState(goal)
  const [name, setName] = useState(goal?.name ?? '')
  const [amount, setAmount] = useState(goal ? formatRupiahInput(goal.amount) : '')
  const [icon, setIcon] = useState(goal?.icon ?? defaultIcon)
  const [deadline, setDeadline] = useState(goal?.deadline ?? '')
  const [walletId, setWalletId] = useState(goal?.walletId ?? '')
  const [walletName, setWalletName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const earliestDeadline = goal?.startDate ?? today

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const target = readWholeRupiah(amount)
    if (!name.trim() || !Number.isSafeInteger(target) || target <= 0 || (deadline && deadline < earliestDeadline)) {
      setError(t('goals.invalid'))
      return
    }
    setSaving(true)
    setError('')
    try {
      if (goal && original) {
        const patch: SavingsGoalPatch = {}
        if (name.trim() !== original.name) patch.name = name.trim()
        if (target !== original.amount) patch.amount = target
        if (icon !== original.icon) patch.icon = icon
        if ((deadline || undefined) !== original.deadline) patch.deadline = deadline || undefined
        if (Object.keys(patch).length) await store.goals.update(original, patch)
        navigate(`/goals/${encodeURIComponent(goal.id)}`, { replace: true })
      } else {
        const id = walletId || crypto.randomUUID()
        const wallet: Wallet | undefined = walletId ? undefined : {
          id, name: walletName.trim() || name.trim(), type: 'savings', icon,
          color: '#2563eb', initialBalance: 0, archived: false, createdAt: new Date().toISOString(),
        }
        await store.goals.create({ id, walletId: id, generation: crypto.randomUUID(), name: name.trim(), amount: target, icon,
          startDate: today, ...(deadline && { deadline }),
        }, wallet)
        navigate(`/goals/${encodeURIComponent(id)}`, { replace: true })
      }
    } catch {
      setError(t(!navigator.onLine ? 'goals.onlineRequired' : 'goals.saveFailed'))
      setSaving(false)
    }
  }

  return <form onSubmit={save} className="space-y-4 rounded-2xl border bg-card p-4">
    <div className="space-y-2">
      <Label htmlFor="goal-name">{t('goals.name')}</Label>
      <Input id="goal-name" className="h-11" maxLength={80} value={name} onChange={event => setName(event.target.value)} />
    </div>
    <RupiahInput label={t('goals.amount')} value={amount} onChange={setAmount} />
    <div className="space-y-2">
      <Label htmlFor="goal-deadline">{t('goals.deadlineOptional')}</Label>
      <Input id="goal-deadline" className="h-11" type="date" min={earliestDeadline} value={deadline}
        onChange={event => setDeadline(event.target.value)} />
    </div>
    {!goal && <>
      <div className="space-y-2">
        <Label htmlFor="goal-wallet">{t('goals.wallet')}</Label>
        <select id="goal-wallet" className={selectClass} value={walletId} onChange={event => setWalletId(event.target.value)}>
          <option value="">{t('goals.newWallet')}</option>
          {wallets.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
        </select>
      </div>
      {!walletId && <div className="space-y-2">
        <Label htmlFor="goal-wallet-name">{t('goals.walletName')}</Label>
        <Input id="goal-wallet-name" className="h-11" maxLength={80} value={walletName}
          placeholder={name.trim()} onChange={event => setWalletName(event.target.value)} />
      </div>}
    </>}
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{t('manage.icon')}</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))] gap-1.5">
        {Object.entries(entryIcons).map(([value, Icon]) => <button key={value} type="button"
          className={cn('grid min-h-11 place-items-center rounded-lg border', icon === value && 'border-primary bg-primary-soft text-primary-ink')}
          aria-label={t(`manage.icons.${value}`, { defaultValue: value })} aria-pressed={icon === value} onClick={() => setIcon(value)}>
          <Icon className="size-5" aria-hidden="true" />
        </button>)}
      </div>
    </fieldset>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" className="h-11 flex-1" disabled={saving}>{t('goals.save')}</Button>
      <Button asChild variant="outline" className="h-11">
        <Link to={goal ? `/goals/${encodeURIComponent(goal.id)}` : '/budgets?tab=goals'}>{t('common.cancel')}</Link>
      </Button>
    </div>
  </form>
}
