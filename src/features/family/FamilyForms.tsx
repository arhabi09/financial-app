import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RupiahInput } from '@/components/ui/rupiah-input'
import { formatRupiah, readWholeRupiah } from '@/lib/money'
import { useFamilyAction } from './familyHooks'
import { FamilyError, type EntryInput, type FamilyRepository, type FamilySource, type SourceKind } from './familyRepository'

export const familySelect = 'h-11 w-full rounded-xl border bg-background px-3 text-base'
export const familyField = 'space-y-2'
export const familyPanel = 'min-w-0 space-y-4 rounded-2xl border bg-card p-4'

export function FamilyNotice({ action }: { action: ReturnType<typeof useFamilyAction> }) {
  const { t } = useTranslation()
  if (action.error) return <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{t(action.error)}</p>
  if (action.notice) return <p role="status" className="rounded-xl bg-income-soft p-3 text-sm text-income-ink">{t(action.notice)}</p>
  return null
}

export function FamilyPanel({ title, children }: { title: string; children: ReactNode }) {
  return <section className={familyPanel}><h2 className="text-lg font-bold tracking-tight">{title}</h2>{children}</section>
}

export function SourceForm({ id, repository }: { id: string; repository: FamilyRepository }) {
  const { t } = useTranslation()
  const action = useFamilyAction()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<SourceKind>('spending')
  const [amount, setAmount] = useState('0')
  return <FamilyPanel title={t('family.addSource')}>
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={event => {
      event.preventDefault()
      void action.run(async () => {
        const balance = readWholeRupiah(amount)
        if (!name.trim() || !Number.isSafeInteger(balance)) throw new FamilyError('invalid-entry')
        await repository.createSource(id, name.trim(), kind, balance)
        setName('')
        setAmount('0')
      }, 'family.saved')
    }}>
      <div className={familyField}><Label htmlFor="family-source-name">{t('manage.name')}</Label>
        <Input id="family-source-name" required maxLength={80} className="h-11 rounded-xl" value={name} onChange={event => setName(event.target.value)} />
      </div>
      <div className={familyField}><Label htmlFor="family-source-kind">{t('manage.type')}</Label>
        <select id="family-source-kind" className={familySelect} value={kind} onChange={event => setKind(event.target.value as SourceKind)}>
          <option value="spending">{t('family.sourceKinds.spending')}</option>
          <option value="savings">{t('family.sourceKinds.savings')}</option>
        </select>
      </div>
      <RupiahInput label={t('manage.opening')} value={amount} onChange={setAmount} />
      <div className="flex items-end"><Button type="submit" disabled={action.busy} className="h-11 rounded-xl">{t('family.addSource')}</Button></div>
      <div className="sm:col-span-2"><FamilyNotice action={action} /></div>
    </form>
  </FamilyPanel>
}

export function FamilyTransactionForm({ id, sources, repository }: { id: string; sources: FamilySource[]; repository: FamilyRepository }) {
  const { t } = useTranslation()
  const action = useFamilyAction()
  const [type, setType] = useState<EntryInput['type']>('expense')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')

  function options(exclude = '') {
    return <>
      <option value="" disabled hidden>{t('family.selectSource')}</option>
      {sources.filter(source => source.id !== exclude).map(source =>
        <option key={source.id} value={source.id}>{source.name} · {formatRupiah(source.balance)}</option>)}
    </>
  }

  if (!sources.length) return null
  return <FamilyPanel title={t('family.record')}>
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={event => {
      event.preventDefault()
      void action.run(async () => {
        await repository.record(id, {
          type, fromId: type === 'income' ? '' : from, toId: type === 'expense' ? '' : to,
          amount: readWholeRupiah(amount), note: note.trim(),
        })
        setAmount('')
        setNote('')
      }, 'family.saved')
    }}>
      <fieldset className="min-w-0 space-y-2 sm:col-span-2">
        <legend className="sr-only">{t('manage.type')}</legend>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
          {(['income', 'expense', 'transfer'] as const).map(option =>
            <label key={option} className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-1 text-center text-xs font-semibold text-muted-foreground has-checked:bg-card has-checked:text-primary-ink has-focus-visible:ring-2 has-focus-visible:ring-ring">
              <input className="sr-only" type="radio" name="family-entry-type" value={option} checked={type === option} onChange={() => setType(option)} />
              {t(`transactions.types.${option}`)}
            </label>)}
        </div>
      </fieldset>
      <div className="sm:col-span-2 [&_[data-slot=input]]:rounded-xl [&_[data-slot=input]]:border-primary/30 [&_[data-slot=input]]:bg-primary-soft">
        <RupiahInput label={t('transactions.amount')} value={amount} onChange={setAmount} large />
      </div>
      {type !== 'income' && <div className={familyField}><Label htmlFor="family-from">{t('family.from')}</Label>
        <select id="family-from" className={familySelect} required value={from} onChange={event => {
          setFrom(event.target.value)
          if (event.target.value === to) setTo('')
        }}>{options()}</select>
      </div>}
      {type !== 'expense' && <div className={familyField}><Label htmlFor="family-to">{t('family.to')}</Label>
        <select id="family-to" className={familySelect} required value={to} onChange={event => setTo(event.target.value)}>
          {options(type === 'transfer' ? from : '')}
        </select>
      </div>}
      <div className={familyField}><Label htmlFor="family-entry-note">{t('transactions.note')}</Label>
        <Input id="family-entry-note" maxLength={500} className="h-11 rounded-xl" value={note} onChange={event => setNote(event.target.value)} />
      </div>
      <div className="sm:col-span-2"><Button type="submit" disabled={action.busy} className="min-h-[3.25rem] w-full rounded-xl">{t('transactions.save')}</Button></div>
      <div className="sm:col-span-2"><FamilyNotice action={action} /></div>
    </form>
  </FamilyPanel>
}
