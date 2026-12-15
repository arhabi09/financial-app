import { Archive, ArchiveRestore, ArrowLeft, ChevronRight, Info, Pencil, Plus, Scale, Wallet as WalletIcon } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useMatch, useParams } from 'react-router'
import { useDraftGuard } from '@/app/useDraftGuard'
import { useEditorNavigation } from '@/app/useEditorNavigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getCategoryName } from '@/data/categoryName'
import { useStore } from '@/data/StoreProvider'
import type { CollectionRepo } from '@/data/store'
import type { Category, CategoryType, SavingsGoal, Transaction, Wallet, WalletType } from '@/data/types'
import { entryIcons as icons } from '@/lib/entryIcons'
import { useLocalToday } from '@/lib/useLocalToday'
import { RupiahInput } from '@/components/ui/rupiah-input'
import { formatRupiah, formatRupiahInput, readWholeRupiah } from '@/lib/money'
import { EntryGlyph } from './EntryGlyph'
import { walletBalances } from './walletBalance'

const walletTypes = ['cash', 'bank', 'ewallet', 'savings', 'other'] as const satisfies readonly WalletType[]
const categoryTypes = ['income', 'expense'] as const satisfies readonly CategoryType[]
const selectClass = 'h-11 w-full rounded-xl border bg-background px-3 text-base'
const actionClass = 'min-h-[3.25rem] w-full rounded-xl font-semibold'

interface Entry {
  id: string
  name: string
  type: string
  icon: string
  color: string
  archived: boolean
  createdAt: string
}

function useCollection<T extends { id: string }>(repo: Pick<CollectionRepo<T>, 'subscribe'>) {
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
  defaultType: CategoryType
  lockType?: boolean
  onSave(draft: Draft, opening: number, original: Draft): Promise<void>
  onClose(): void
  closeAfterSave?: boolean
  onDirty?(dirty: boolean): void
}

function EntryEditor({ kind, item, displayName, opening, defaultType, lockType, onSave, onClose, onDirty, closeAfterSave = true }: EditorProps) {
  const { t } = useTranslation()
  const wallets = kind === 'wallets'
  const types = wallets ? walletTypes : categoryTypes
  const [original] = useState<Draft>({
    name: displayName,
    type: item?.type ?? (wallets ? 'cash' : defaultType),
    color: item?.color ?? '#2563eb',
    icon: item?.icon ?? (wallets ? 'wallet' : 'tag'),
    opening: formatRupiahInput(opening ?? 0),
  })
  const [draft, setDraft] = useState(original)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  useEffect(() => { onDirty?.(JSON.stringify(original) !== JSON.stringify(draft)) }, [draft, original, onDirty])
  function set(key: keyof Draft, value: string) {
    setDraft(previous => ({ ...previous, [key]: value }))
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    if (saving) return
    const name = draft.name.trim()
    if (!name) return setError(t('manage.invalidName'))
    const amount = readWholeRupiah(draft.opening)
    if (wallets && !Number.isSafeInteger(amount)) {
      return setError(t('manage.invalidBalance'))
    }
    if (wallets && amount !== readWholeRupiah(original.opening) && amount < (opening ?? 0)) {
      return setError(t('manage.minimumBalance', { amount: formatRupiah(opening ?? 0) }))
    }
    setSaving(true)
    setError('')
    try {
      await onSave({ ...draft, name }, amount, original)
      if (closeAfterSave) onClose()
    } catch {
      setError(t('manage.writeFailed'))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="entry-name">{t('manage.name')}</Label>
          <Input autoFocus id="entry-name" className="h-11 rounded-xl" maxLength={80} value={draft.name} onChange={event => set('name', event.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="entry-type">{t('manage.type')}</Label>
          <select id="entry-type" className={selectClass} value={draft.type} disabled={lockType || (!wallets && !!item)} onChange={event => set('type', event.target.value)}>
            {types.map(type => <option key={type} value={type}>{t(`manage.types.${type}`)}</option>)}
          </select>
          {wallets && lockType && <p className="text-xs text-muted-foreground">{t('goals.walletTypeLocked')}</p>}
        </div>
        {wallets && <RupiahInput label={t('manage.opening')} value={draft.opening} onChange={value => set('opening', value)} />}
        <fieldset className="space-y-2 sm:col-span-2">
          <legend className="text-sm font-medium">{t('manage.icon')}</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(icons).map(([id, Icon]) => <button
              key={id}
              type="button"
              aria-label={t(`manage.icons.${id}`)}
              aria-pressed={draft.icon === id}
              onClick={() => set('icon', id)}
              className="grid size-11 place-items-center rounded-xl border bg-background text-muted-foreground aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary-ink"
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
        <Button type="submit" disabled={saving} className="h-12 flex-1 rounded-xl">{t('manage.save')}</Button>
        <Button type="button" variant="outline" disabled={saving} className="h-12 flex-1 rounded-xl" onClick={onClose}>{t('common.cancel')}</Button>
      </div>
    </form>
  )
}

function RoutedEditor(props: EditorProps) {
  const [dirty, setDirty] = useState(false)
  const release = useDraftGuard(dirty)
  return <EntryEditor {...props} onDirty={setDirty} onSave={async (...args) => {
    await props.onSave(...args)
    release()
  }} />
}

export function CreateEntry({ categoryType, created, cancel, onDirty }: {
  categoryType?: CategoryType
  created(id: string): void
  cancel(): void
  onDirty(dirty: boolean): void
}) {
  const store = useStore()
  return <EntryEditor kind={categoryType ? 'categories' : 'wallets'} displayName=""
    defaultType={categoryType ?? 'expense'} lockType={Boolean(categoryType)}
    closeAfterSave={false} onClose={cancel} onDirty={onDirty}
    onSave={async ({ name, type, icon, color }, initialBalance) => {
      const entry = { ...newEntry(), name, icon, color }
      if (categoryType) await store.categories.create({ ...entry, type: categoryType })
      else await store.wallets.create({ ...entry, type: type as WalletType, initialBalance })
      created(entry.id)
    }} />
}

interface ManageProps<T extends Entry> {
  kind: 'wallets' | 'categories'
  repo: CollectionRepo<T>
  name(item: T): string
  balance?(item: T): bigint | undefined
  opening?(item: T): number
  ready?: boolean
  linkedGoals?: SavingsGoal[] | null
  retryRelated?: () => void
  save(item: T | undefined, draft: Draft, opening: number, original: Draft): Promise<void>
}

function ManagePage<T extends Entry>({ kind, repo, name, balance, opening, ready = true, linkedGoals, retryRelated, save }: ManageProps<T>) {
  const { t, i18n } = useTranslation()
  const { items, failed, retry } = useCollection(repo)
  const parent = kind === 'wallets' ? '/wallets' : '/more/categories'
  const { id } = useParams()
  const creating = Boolean(useMatch(parent + '/new'))
  const editing = creating || id !== undefined
  const { open, close } = useEditorNavigation(parent, editing)

  const [writeError, setWriteError] = useState(false)
  const [categoryType, setCategoryType] = useState<CategoryType>('expense')
  const [selectedId, setSelectedId] = useState<string>()
  const wallets = kind === 'wallets'
  const item = items?.find(entry => entry.id === id)

  async function changeArchive(entry: T) {
    setWriteError(false)
    try {
      await repo.update(entry.id, { archived: !entry.archived } as Partial<Omit<T, 'id'>>)
    } catch {
      setWriteError(true)
    }
  }

  const sorted = items?.slice().sort((a, b) => name(a).localeCompare(name(b), i18n.language))
  const active = sorted?.filter(entry => !entry.archived) ?? []
  const visibleEntries = wallets ? active : active.filter(entry => entry.type === categoryType)
  const archived = sorted?.filter(entry => entry.archived) ?? []
  const selected = wallets ? active.find(entry => entry.id === selectedId) ?? active[0] : undefined
  const disabled = failed || !ready
  const reconcileAvailable = selected && !disabled

  function renderList(entries: T[]) {
    return <ul className="divide-y rounded-2xl border bg-card px-3">
      {entries.map(entry => {
        const entryName = name(entry)
        const amount = balance?.(entry)
        const linkedGoal = linkedGoals?.find(goal => goal.walletId === entry.id)
        const lockArchive = entry.type === 'savings' && !entry.archived
          && (linkedGoals === null || Boolean(linkedGoal && !linkedGoal.completedAt))
        const archiveAction = entry.archived ? 'restore' : 'archive'
        const ArchiveIcon = entry.archived ? ArchiveRestore : Archive
        const summary = <>
          <EntryGlyph {...entry} />
          <span className="min-w-0 flex-1">
            <span className="block break-words text-sm font-semibold">{entryName}</span>
            {lockArchive && <span className="block text-xs text-muted-foreground">{t('goals.walletArchiveLocked')}</span>}
            {(wallets || entry.archived) && <span className="block text-xs text-muted-foreground">{t(`manage.types.${entry.type}`)}</span>}
          </span>
          {amount !== undefined && <span className="max-w-[48%] break-words text-right text-sm tabular-nums">{formatRupiah(amount)}</span>}
        </>
        return <li key={entry.id} className={wallets ? 'flex flex-wrap items-center gap-x-1 py-1' : 'flex items-center gap-1 py-1'}>
          {wallets ? <>
            {entry.archived ? <div className="flex min-h-12 min-w-0 flex-1 basis-44 items-center gap-2.5 py-2">{summary}</div> :
              <label className="flex min-h-12 min-w-0 flex-1 basis-44 cursor-pointer items-center gap-2.5 rounded-xl py-2">
                {summary}
                <input type="radio" name="reconcile-wallet" value={entry.id} checked={selected?.id === entry.id}
                  className="size-4 shrink-0 accent-primary" disabled={disabled} onChange={() => setSelectedId(entry.id)} />
              </label>}
            <div className="ml-auto flex shrink-0 items-center">
              <Button type="button" variant="ghost" aria-label={t('manage.editNamed', { name: entryName })}
                title={t('manage.editAction')} size="icon" disabled={disabled} className="size-11 rounded-xl text-muted-foreground"
                onClick={() => open(parent + '/' + encodeURIComponent(entry.id) + '/edit')}>
                <Pencil aria-hidden="true" />
              </Button>
              <Button type="button" variant="ghost" aria-label={t(`manage.${archiveAction}Named`, { name: entryName })}
                title={t(lockArchive ? 'goals.walletArchiveLocked' : `manage.${archiveAction}`)} size="icon" disabled={failed || lockArchive}
                className="size-11 rounded-xl text-muted-foreground" onClick={() => void changeArchive(entry)}>
                <ArchiveIcon aria-hidden="true" />
              </Button>
            </div>
          </> : <>
            <button type="button" aria-label={t('manage.editNamed', { name: entryName })} disabled={disabled}
              className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl py-2 text-left hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              onClick={() => open(parent + '/' + encodeURIComponent(entry.id) + '/edit')}>
              {summary}<ChevronRight size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
            <Button type="button" variant="ghost" size="icon" aria-label={t(`manage.${archiveAction}Named`, { name: entryName })}
              title={t(`manage.${archiveAction}`)} disabled={failed} className="size-11 rounded-xl text-muted-foreground"
              onClick={() => void changeArchive(entry)}><ArchiveIcon aria-hidden="true" /></Button>
          </>}
        </li>
      })}
    </ul>
  }

  const failure = (failed || retryRelated) && <div className="space-y-2">
    <p role="alert" className="text-sm text-destructive">{t('manage.readFailed')}</p>
    <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={() => {
      if (failed) retry()
      retryRelated?.()
    }}>{t('common.retry')}</Button>
  </div>

  if (editing) return (
    <section className="mx-auto max-w-xl space-y-4 px-5 py-4">
      <button type="button" onClick={close} className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft size={18} aria-hidden="true" />{t(`manage.title.${kind}`)}
      </button>
      <h1 className="text-3xl font-bold tracking-tight">{t(`manage.${creating ? 'add' : 'edit'}.${kind}`)}</h1>
      {failure || (items === null || !ready ? <p role="status">{t('manage.loading')}</p> :
        creating || item ? <RoutedEditor
          key={id ? 'edit-' + id : 'new'}
          kind={kind}
          item={item}
          defaultType={categoryType}
          lockType={item?.type === 'savings' && (linkedGoals === null || linkedGoals?.some(goal => goal.walletId === item.id))}
          displayName={item ? name(item) : ''}
          opening={item ? opening?.(item) : undefined}
          onClose={close}
          onSave={(draft, amount, original) => {
            setWriteError(false)
            return save(item, draft, amount, original).then(() => {
              if (!wallets && !item) setCategoryType(draft.type as CategoryType)
            })
          }}
        /> : <p role="status">{t('manage.missing')}</p>)}
    </section>
  )

  return (
    <section className="mx-auto flex min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-xl flex-col gap-4 px-5 py-4 md:min-h-[min(46rem,calc(100dvh-4rem))]">
      {!wallets && <div><Link to="/more" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft size={18} aria-hidden="true" />{t('page.more')}
      </Link></div>}
      <header className="space-y-1">
        <h1 className="text-[1.875rem] leading-tight font-bold tracking-tight">{t(`manage.title.${kind}`)}</h1>
        <p className="text-sm text-muted-foreground">{t(`manage.description.${kind}`)}</p>
      </header>
      {writeError && <p role="alert" className="text-sm text-destructive">{t('manage.writeFailed')}</p>}
      {failure}
      {items === null || !ready ? !failed && !retryRelated && <p role="status" className="text-muted-foreground">{t('manage.loading')}</p> : <>
        {wallets && active.length > 0 && <div className="kantong-balance rounded-2xl p-5">
          <div className="flex items-center gap-2 text-sm font-medium"><WalletIcon size={17} aria-hidden="true" />{t(archived.length ? 'manage.activeWalletTotal' : 'manage.walletTotal')}</div>
          <p className="mt-2 break-words text-3xl tracking-tight tabular-nums sm:text-4xl">{formatRupiah(active.reduce((total, entry) => total + (balance?.(entry) ?? 0n), 0n))}</p>
          <p className="mt-2 text-xs">{t('manage.walletCount', { count: active.length })}</p>
        </div>}
        {!wallets && <div role="group" aria-label={t('manage.type')} className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
          {categoryTypes.map(type => <button key={type} type="button" aria-pressed={categoryType === type}
            onClick={() => setCategoryType(type)}
            className="min-h-11 rounded-lg px-2 text-sm font-semibold text-muted-foreground outline-ring focus-visible:outline-2 aria-pressed:bg-card aria-pressed:text-primary-ink">
            {t(`manage.types.${type}`)}
          </button>)}
        </div>}
        {visibleEntries.length > 0 ? <section className="space-y-2">
          {wallets && <h2 className="text-lg font-bold tracking-tight">{t('manage.walletList')}</h2>}
          {renderList(visibleEntries)}
        </section> : wallets ? <div className="space-y-3 py-8 text-center">
          <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-lavender-soft text-lavender-ink">
            <WalletIcon size={25} aria-hidden="true" />
          </div>
          <h2 className="text-xl font-bold tracking-tight">{t('manage.empty.wallets')}</h2>
          <p className="text-sm text-muted-foreground">{t('manage.walletEmptyHint')}</p>
        </div> : <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">{t('manage.empty.categories')}</p>}
        {reconcileAvailable && <p role="status" className="flex items-center gap-2 rounded-xl bg-primary-soft p-3 text-sm text-primary-ink">
          <Info size={18} className="shrink-0" aria-hidden="true" />{t('manage.walletSelected', { name: name(selected) })}
        </p>}
      </>}
      {archived.length > 0 && <section className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight">{t('manage.archived')}</h2>
        {renderList(archived)}
      </section>}
      <div className={wallets ? "space-y-2 py-2" : "sticky bottom-[env(safe-area-inset-bottom)] z-10 mt-auto space-y-2 bg-background pt-2 pb-3 md:static md:pb-0"}>
        <Button type="button" variant={reconcileAvailable ? 'outline' : 'default'} className={actionClass}
          disabled={!items || disabled} onClick={() => open(parent + '/new')}>
          {t(`manage.add.${kind}`)}<Plus aria-hidden="true" />
        </Button>
        {reconcileAvailable && <Button asChild className={actionClass}>
          <Link to={`/wallets/${encodeURIComponent(selected.id)}/reconcile`}
            aria-label={t('reconcile.named', { name: name(selected) })}>{t('reconcile.action')}<Scale aria-hidden="true" /></Link>
        </Button>}
      </div>
    </section>
  )
}

function newEntry() {
  return { id: crypto.randomUUID(), archived: false, createdAt: new Date().toISOString() }
}

export function WalletsPage() {
  const store = useStore()
  const { items: linkedGoals } = useCollection(store.goals)
  const { items: transactions, failed, retry } = useCollection<Transaction>(store.transactions)
  const today = useLocalToday()
  const balances = walletBalances(transactions ?? [], today)

  return <ManagePage<Wallet>
    kind="wallets"
    repo={store.wallets}
    linkedGoals={linkedGoals}
    ready={transactions !== null && !failed}
    retryRelated={failed ? retry : undefined}
    name={wallet => wallet.name}
    balance={wallet => transactions ? BigInt(wallet.initialBalance) + (balances.get(wallet.id) ?? 0n) : undefined}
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
      if (initialBalance !== readWholeRupiah(original.opening)) patch.initialBalance = initialBalance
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
