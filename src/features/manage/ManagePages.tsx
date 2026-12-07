import {
  ArrowLeft, Briefcase, Car, Clapperboard, Ellipsis, Gift, GraduationCap, HandHeart,
  HeartPulse, Landmark, Plus, Receipt, ShoppingBag, Tag, Utensils, Wallet as WalletIcon,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getCategoryName } from '@/data/categoryName'
import { useStore } from '@/data/StoreProvider'
import type { CollectionRepo } from '@/data/store'
import type { Category, CategoryType, Transaction, Wallet, WalletType } from '@/data/types'
import { formatRupiah } from '@/lib/money'
import { walletBalances } from './walletBalance'

const icons = {
  wallet: WalletIcon, landmark: Landmark, tag: Tag, utensils: Utensils, car: Car,
  'shopping-bag': ShoppingBag, receipt: Receipt, clapperboard: Clapperboard, 'heart-pulse': HeartPulse,
  'graduation-cap': GraduationCap, ellipsis: Ellipsis, briefcase: Briefcase, gift: Gift, 'hand-heart': HandHeart,
}
const walletTypes = ['cash', 'bank', 'ewallet', 'other'] as const satisfies readonly WalletType[]
const categoryTypes = ['income', 'expense'] as const satisfies readonly CategoryType[]
const selectClass = 'h-11 w-full rounded-lg border bg-background px-3 text-base'

interface Entry {
  id: string
  name: string
  type: string
  icon: string
  color: string
  archived: boolean
  createdAt: string
}

function useCollection<T extends { id: string }>(repo: CollectionRepo<T>) {
  const [items, setItems] = useState<T[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => repo.subscribe(setItems, () => setFailed(true)), [repo, attempt])
  return {
    items,
    failed,
    retry() {
      setFailed(false)
      setAttempt(previous => previous + 1)
    },
  }
}

interface Draft {
  name: string
  type: string
  icon: string
  color: string
  opening: string
}

interface EditorProps {
  kind: 'wallets' | 'categories'
  item?: Entry
  displayName: string
  opening?: number
  onSave(draft: Draft, opening: number, original: Draft): Promise<void>
  onClose(): void
}

function EntryEditor({ kind, item, displayName, opening, onSave, onClose }: EditorProps) {
  const { t } = useTranslation()
  const wallets = kind === 'wallets'
  const types = wallets ? walletTypes : categoryTypes
  const [original] = useState<Draft>({
    name: displayName,
    type: item?.type ?? (wallets ? 'cash' : 'expense'),
    color: item?.color ?? '#2563eb',
    icon: item?.icon ?? (wallets ? 'wallet' : 'tag'),
    opening: String(opening ?? 0),
  })
  const [draft, setDraft] = useState(original)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (key: keyof Draft, value: string) => setDraft(previous => ({ ...previous, [key]: value }))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const name = draft.name.trim()
    if (!name) return setError(t('manage.invalidName'))
    const input = draft.opening.trim()
    const amount = Number(input.replaceAll('.', ''))
    if (wallets && (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(input) || !Number.isSafeInteger(amount))) {
      return setError(t('manage.invalidBalance'))
    }
    if (wallets && amount !== Number(original.opening) && amount < (opening ?? 0)) {
      return setError(t('manage.minimumBalance', { amount: formatRupiah(opening ?? 0) }))
    }
    setSaving(true)
    setError('')
    try {
      await onSave({ ...draft, name }, amount, original)
      onClose()
    } catch {
      setError(t('manage.writeFailed'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border bg-card p-4">
      <h2 className="text-lg font-semibold">{t(`manage.${item ? 'edit' : 'add'}.${kind}`)}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="entry-name">{t('manage.name')}</Label>
          <Input autoFocus id="entry-name" className="h-11" maxLength={80} value={draft.name} onChange={event => set('name', event.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="entry-type">{t('manage.type')}</Label>
          <select id="entry-type" className={selectClass} value={draft.type} disabled={!wallets && !!item} onChange={event => set('type', event.target.value)}>
            {types.map(type => <option key={type} value={type}>{t(`manage.types.${type}`)}</option>)}
          </select>
        </div>
        {wallets && <div className="space-y-2">
          <Label htmlFor="entry-opening">{t('manage.opening')}</Label>
          <Input id="entry-opening" className="h-11" type="text" inputMode="numeric" value={draft.opening} onChange={event => set('opening', event.target.value)} />
        </div>}
        <fieldset className="space-y-2 sm:col-span-2">
          <legend className="text-sm font-medium">{t('manage.icon')}</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(icons).map(([id, Icon]) => <button
              key={id}
              type="button"
              aria-label={t(`manage.icons.${id}`)}
              aria-pressed={draft.icon === id}
              onClick={() => set('icon', id)}
              className="grid size-11 place-items-center rounded-lg border bg-background text-muted-foreground aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-foreground"
            ><Icon size={20} aria-hidden="true" /></button>)}
          </div>
        </fieldset>
        <div className="space-y-2">
          <Label htmlFor="entry-color">{t('manage.color')}</Label>
          <Input id="entry-color" type="color" className="h-11 w-24" value={draft.color} onChange={event => set('color', event.target.value)} />
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving} className="h-11">{t('manage.save')}</Button>
        <Button type="button" variant="outline" disabled={saving} className="h-11" onClick={onClose}>{t('common.cancel')}</Button>
      </div>
    </form>
  )
}

interface ManageProps<T extends Entry> {
  kind: 'wallets' | 'categories'
  repo: CollectionRepo<T>
  name(item: T): string
  balance?(item: T): number | undefined
  opening?(item: T): number
  ready?: boolean
  retryRelated?: () => void
  save(item: T | undefined, draft: Draft, opening: number, original: Draft): Promise<void>
}

function ManagePage<T extends Entry>({ kind, repo, name, balance, opening, ready = true, retryRelated, save }: ManageProps<T>) {
  const { t, i18n } = useTranslation()
  const { items, failed, retry } = useCollection(repo)
  const [editing, setEditing] = useState<string | null>(null)
  const [writeError, setWriteError] = useState(false)
  const item = items?.find(entry => entry.id === editing)

  async function changeArchive(entry: T) {
    setWriteError(false)
    try {
      await repo.update(entry.id, { archived: !entry.archived } as Partial<Omit<T, 'id'>>)
    } catch {
      setWriteError(true)
    }
  }

  function renderList(entries: T[]) {
    return (
      <ul className="grid gap-3 lg:grid-cols-2">
        {entries.map(entry => {
          const Icon = icons[entry.icon as keyof typeof icons] ?? Tag
          const entryName = name(entry)
          const amount = balance?.(entry)
          return <li key={entry.id} className="min-w-0 space-y-3 rounded-xl border bg-card p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted" style={{ color: entry.color }}>
                <Icon size={20} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="break-words font-semibold">{entryName}</p>
                <p className="text-sm text-muted-foreground">{t(`manage.types.${entry.type}`)}</p>
              </div>
            </div>
            {amount !== undefined && <p className="font-semibold tabular-nums">{formatRupiah(amount)}</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="h-11" disabled={failed || !ready || editing !== null} aria-label={t('manage.editNamed', { name: entryName })} onClick={() => setEditing(entry.id)}>{t('manage.editAction')}</Button>
              <Button type="button" variant="ghost" className="h-11" disabled={failed || editing !== null} aria-label={t(entry.archived ? 'manage.restoreNamed' : 'manage.archiveNamed', { name: entryName })} onClick={() => void changeArchive(entry)}>
                {t(entry.archived ? 'manage.restore' : 'manage.archive')}
              </Button>
            </div>
          </li>
        })}
      </ul>
    )
  }

  const sorted = items?.slice().sort((a, b) => name(a).localeCompare(name(b), i18n.language))
  const active = sorted?.filter(entry => !entry.archived) ?? []
  const archived = sorted?.filter(entry => entry.archived) ?? []
  const groups = kind === 'categories'
    ? categoryTypes.map(type => ({ key: type, entries: active.filter(entry => entry.type === type) }))
    : [{ key: 'active', entries: active }]

  return (
    <section className="space-y-5 p-4">
      <Link to="/more" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft size={16} aria-hidden="true" />{t('page.more')}
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t(`manage.title.${kind}`)}</h1>
        <Button type="button" className="h-11" disabled={!items || failed || !ready || editing !== null} onClick={() => setEditing('new')}>
          <Plus aria-hidden="true" />{t(`manage.add.${kind}`)}
        </Button>
      </header>
      {writeError && <p role="alert" className="text-sm text-destructive">{t('manage.writeFailed')}</p>}
      {editing !== null && (editing === 'new' || item) && <EntryEditor
        key={editing}
        kind={kind}
        item={item}
        displayName={item ? name(item) : ''}
        opening={item ? opening?.(item) : undefined}
        onClose={() => setEditing(null)}
        onSave={(draft, amount, original) => {
          setWriteError(false)
          return save(item, draft, amount, original)
        }}
      />}
      {(failed || retryRelated) && <div className="space-y-2">
        <p role="alert" className="text-sm text-destructive">{t('manage.readFailed')}</p>
        <Button type="button" variant="outline" className="h-11" onClick={() => {
          if (failed) retry()
          retryRelated?.()
        }}>{t('common.retry')}</Button>
      </div>}
      {items === null || !ready ? !failed && !retryRelated && <p role="status" className="text-muted-foreground">{t('manage.loading')}</p> :
        groups.map(group => <section key={group.key} className="space-y-3">
          {kind === 'categories' && <h2 className="text-lg font-semibold">{t(`manage.types.${group.key}`)}</h2>}
          {group.entries.length ? renderList(group.entries) : <p className="rounded-xl border p-4 text-muted-foreground">{t(`manage.empty.${kind}`)}</p>}
        </section>)}
      {archived.length > 0 && <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('manage.archived')}</h2>
        {renderList(archived)}
      </section>}
    </section>
  )
}

function newEntry() {
  return { id: crypto.randomUUID(), archived: false, createdAt: new Date().toISOString() }
}

function localToday() {
  const date = new Date()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function WalletsPage() {
  const store = useStore()
  const { items: transactions, failed, retry } = useCollection<Transaction>(store.transactions)
  const balances = walletBalances(transactions ?? [], localToday())

  return <ManagePage<Wallet>
    kind="wallets"
    repo={store.wallets}
    ready={transactions !== null && !failed}
    retryRelated={failed ? retry : undefined}
    name={wallet => wallet.name}
    balance={wallet => transactions ? wallet.initialBalance + (balances.get(wallet.id) ?? 0) : undefined}
    opening={wallet => wallet.initialBalance}
    save={async (wallet, { name, type, icon, color }, initialBalance, original) => {
      if (!wallet) {
        await store.wallets.create({ ...newEntry(), name, type: type as WalletType, icon, color, initialBalance })
        return
      }
      const patch: Partial<Omit<Wallet, 'id'>> = {}
      if (name !== original.name) patch.name = name
      if (type !== original.type) patch.type = type as WalletType
      if (icon !== original.icon) patch.icon = icon
      if (color !== original.color) patch.color = color
      if (initialBalance !== Number(original.opening)) patch.initialBalance = initialBalance
      if (Object.keys(patch).length) await store.wallets.update(wallet.id, patch)
    }}
  />
}

export function CategoriesPage() {
  const store = useStore()
  const { t } = useTranslation()

  return <ManagePage<Category>
    kind="categories"
    repo={store.categories}
    name={category => getCategoryName(category, t)}
    save={async (category, { name, type, icon, color }, _opening, original) => {
      if (!category) {
        await store.categories.create({ ...newEntry(), name, type: type as CategoryType, icon, color })
        return
      }
      const patch: Partial<Omit<Category, 'id'>> = {}
      if (icon !== original.icon) patch.icon = icon
      if (color !== original.color) patch.color = color
      if (name !== original.name) {
        patch.name = name
        patch.nameKey = undefined
      }
      if (Object.keys(patch).length) await store.categories.update(category.id, patch)
    }}
  />
}
