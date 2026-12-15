import { Check, ChevronDown, Plus, Search, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getCategoryName } from '@/data/categoryName'
import type { Category, CategoryType, Wallet } from '@/data/types'
import { formatRupiah } from '@/lib/money'
import { cn } from '@/lib/utils'
import { EntryGlyph } from './EntryGlyph'
import { CreateEntry } from './ManagePages'

type Props = {
  label: string
  hint: string
  value: string
  onChange(id: string): void
  checkedIds?: string[]
  resetLabel?: string
  compact?: boolean
  allowCreate?: boolean
  hideLabel?: boolean
  disabled?: boolean
} & ({ wallets: Wallet[]; balances: Map<string, bigint>; categories?: never; categoryType?: never }
  | { categories: Category[]; categoryType?: CategoryType; wallets?: never; balances?: never })

export function EntryPicker(props: Props) {
  const { t } = useTranslation()
  const { label, hint, value, compact, resetLabel, hideLabel } = props
  const id = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [dirty, setDirty] = useState(false)
  const entries = props.wallets ?? props.categories
  const name = (entry: Wallet | Category) => 'initialBalance' in entry ? entry.name : getCategoryName(entry, t)
  const multiple = props.checkedIds
  const selections = multiple && entries.filter(row => multiple.includes(row.id)).map(name)
  const selected = entries.find(entry => entry.id === value)
  const term = query.trim().toLocaleLowerCase()
  const filtered = term ? entries.filter(entry => name(entry).toLocaleLowerCase().includes(term)) : entries
  const search = t(props.wallets ? 'ux.walletSearch' : 'ux.categorySearch')
  const add = t(props.wallets ? 'manage.add.wallets' : 'manage.add.categories')

  function dismiss() {
    if (creating && dirty && !window.confirm(t('ux.discard'))) return
    if (creating) {
      setCreating(false)
      setDirty(false)
    } else {
      setOpen(false)
      setQuery('')
    }
  }

  function select(id: string) {
    props.onChange(id)
    setDirty(false)
    setCreating(false)
    setQuery('')
    setOpen(false)
  }

  return <Dialog.Root open={open} onOpenChange={next => next ? setOpen(true) : dismiss()}>
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} id={id + '-label'} className={compact || hideLabel ? 'sr-only' : 'text-sm font-semibold'}>{label}</label>
      <Dialog.Trigger id={id} type="button" value={value} disabled={props.disabled}
        aria-labelledby={id + '-label ' + id + '-value'}
        className={cn('flex w-full items-center justify-between gap-2 rounded-xl border bg-card text-left font-medium focus-visible:ring-2 focus-visible:ring-ring',
          compact ? 'h-11 px-2 text-xs' : 'min-h-[3.125rem] px-3 py-1 text-sm')}>
        {selected && !compact && <EntryGlyph {...selected} />}
        <span id={id + '-value'} className={cn('min-w-0 flex-1', compact ? 'truncate' : 'wrap-anywhere', !selected && !compact && 'text-muted-foreground')}>
          {selections ? selections.join(', ') || hint : selected ? name(selected) : hint}
        </span>
        <ChevronDown size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
      </Dialog.Trigger>
    </div>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-black/45" />
      <Dialog.Content aria-describedby={undefined} onKeyDown={event => event.stopPropagation()}
        onClick={event => event.stopPropagation()}
        className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[90dvh] max-w-lg flex-col gap-3 rounded-t-3xl bg-background px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] text-foreground shadow-xl md:bottom-auto md:top-1/2 md:-translate-y-1/2 md:rounded-3xl">
        <div className="mx-auto h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30 md:hidden" />
        <div className="flex items-center justify-between">
          <Dialog.Title className="text-xl font-bold">{creating ? add : label}</Dialog.Title>
          <Dialog.Close type="button" className="grid size-11 place-items-center rounded-full hover:bg-muted" aria-label={t('ux.close')}><X size={20} /></Dialog.Close>
        </div>
        {creating ? <div className="overflow-y-auto">
          <CreateEntry categoryType={props.categoryType} created={select} cancel={dismiss} onDirty={setDirty} />
        </div> : <>
          <div className="flex min-h-12 items-center gap-2 rounded-xl bg-muted px-3 focus-within:ring-2 focus-within:ring-ring">
            <Search size={18} className="text-muted-foreground" aria-hidden="true" />
            <input type="search" aria-label={search} placeholder={search} value={query} className="min-w-0 flex-1 bg-transparent outline-none"
              onChange={event => setQuery(event.target.value)}
              onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); if (filtered.length === 1) select(filtered[0].id) } }} />
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            {resetLabel && !query && <button className="min-h-11 w-full text-left font-medium text-primary-ink" type="button" onClick={() => select('')}>{resetLabel}</button>}
            {open && filtered.map(entry => multiple ? <label key={entry.id}
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-2 py-2 hover:bg-muted has-checked:bg-primary-soft">
              <EntryGlyph {...entry} />
              <span className="min-w-0 flex-1 wrap-anywhere">{name(entry)}</span>
              <input type="checkbox" checked={multiple.includes(entry.id)} className="size-5 accent-primary"
                onChange={() => props.onChange(entry.id)} />
            </label> : <button key={entry.id} type="button" aria-pressed={entry.id === value} aria-label={name(entry)}
              aria-describedby={'initialBalance' in entry ? id + entry.id : undefined}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-muted aria-pressed:bg-primary-soft"
              onClick={() => select(entry.id)}>
              <EntryGlyph {...entry} />
              <span className="min-w-0 flex-1 font-medium wrap-anywhere">{name(entry)}</span>
              {'initialBalance' in entry && <span id={id + entry.id} className="max-w-[48%] text-right text-sm tabular-nums wrap-anywhere">
                {formatRupiah(BigInt(entry.initialBalance) + (props.balances?.get(entry.id) ?? 0n))}
              </span>}
              {entry.id === value && <Check size={18} aria-hidden="true" className="text-primary-ink" />}
            </button>)}
            {!filtered.length && <p role="status" className="py-6 text-center text-sm text-muted-foreground">{t('ux.noResults')}</p>}
          </div>
          {multiple && <Dialog.Close type="button" className="min-h-11 rounded-xl bg-primary font-semibold text-primary-foreground">{t('ux.done')}</Dialog.Close>}
          {props.allowCreate && (props.wallets || props.categoryType) && <button type="button" className="flex min-h-12 items-center justify-center gap-2 border-t font-semibold text-primary-ink" onClick={() => setCreating(true)}>
            <Plus size={18} />{add}
          </button>}
        </>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
