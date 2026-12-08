import { useCallback, useMemo, useState } from 'react'
import { reload, sendEmailVerification } from 'firebase/auth'
import { Link, useNavigate, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getFirebase } from '@/data/firebase/app'
import { TransactionLoadState } from '@/features/transactions/TransactionLoadState'
import { formatRupiah } from '@/lib/money'
import { FamilyNotice, FamilyPanel, FamilyTransactionForm, SourceForm, familyField } from './FamilyForms'
import { useFamilyAction, useFamilyList } from './familyHooks'
import { FamilyInvites, FamilyMembers } from './FamilyMembers'
import {
  createFamilyRepository, FamilyError, type FamilyEntry, type FamilyLink, type FamilyMember,
  type FamilyRepository, type FamilySource,
} from './familyRepository'

function FamilyStart({ repository, groups }: { repository: FamilyRepository; groups: FamilyLink[] }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const create = useFamilyAction()
  const join = useFamilyAction()
  const [name, setName] = useState('')
  const [code, setCode] = useState('')

  return <>
    {groups.length ? <ul className="grid gap-3 md:grid-cols-2">
      {groups.map(group => <li key={group.id}>
        <Link to={`/family/${group.id}`} className="flex min-h-14 items-center rounded-xl border bg-card px-4 font-semibold hover:bg-accent">
          {group.name}
        </Link>
      </li>)}
    </ul> : <p className="text-sm text-muted-foreground">{t('family.empty')}</p>}
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <FamilyPanel title={t('family.create')}>
        <form className="space-y-3" onSubmit={event => {
          event.preventDefault()
          void create.run(async () => {
            if (!name.trim()) throw new FamilyError('invalid-entry')
            const id = await repository.createGroup(name.trim())
            navigate(`/family/${id}`)
          })
        }}>
          <div className={familyField}><Label htmlFor="family-name">{t('family.groupName')}</Label>
            <Input id="family-name" required maxLength={80} className="h-11" value={name} onChange={event => setName(event.target.value)} />
          </div>
          <Button type="submit" disabled={create.busy} className="h-11">{t('family.create')}</Button>
          <FamilyNotice action={create} />
        </form>
      </FamilyPanel>
      <FamilyPanel title={t('family.join')}>
        <form className="space-y-3" onSubmit={event => {
          event.preventDefault()
          void join.run(async () => {
            const user = getFirebase().auth.currentUser
            if (!user) throw new FamilyError('verify-email')
            await reload(user)
            if (!user.emailVerified) throw new FamilyError('verify-email')
            await user.getIdToken(true)
            const id = await repository.join(code)
            navigate(`/family/${id}`)
          })
        }}>
          <div className={familyField}><Label htmlFor="family-code">{t('family.code')}</Label>
            <Input id="family-code" required className="h-11" value={code} autoCapitalize="none" autoComplete="off"
              onChange={event => setCode(event.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={join.busy} className="h-11">{t('family.join')}</Button>
            <Button type="button" variant="outline" disabled={join.busy} className="h-11" onClick={() => void join.run(async () => {
              const user = getFirebase().auth.currentUser
              if (!user) throw new FamilyError('verify-email')
              await reload(user)
              if (!user.emailVerified) await sendEmailVerification(user)
            }, 'family.verificationSent')}>{t('family.sendVerification')}</Button>
          </div>
          <FamilyNotice action={join} />
        </form>
      </FamilyPanel>
    </div>
  </>
}

function FamilyDetail({ group, uid, repository }: { group: FamilyLink; uid: string; repository: FamilyRepository }) {
  const { t, i18n } = useTranslation()
  const { id } = group
  const memberList = useFamilyList(useCallback((next: (items: FamilyMember[] | null) => void, fail: (error: Error) => void) =>
    repository.watchMembers(id, next, fail), [id, repository]))
  const sourceList = useFamilyList(useCallback((next: (items: FamilySource[] | null) => void, fail: (error: Error) => void) =>
    repository.watchSources(id, next, fail), [id, repository]))
  const entryList = useFamilyList(useCallback((next: (items: FamilyEntry[] | null) => void, fail: (error: Error) => void) =>
    repository.watchEntries(id, next, fail), [id, repository]))
  const role = memberList.items?.find(member => member.id === uid)?.role
  const sources = sourceList.items
  const entries = entryList.items
  const members = memberList.items
  const failed = memberList.failed || sourceList.failed || entryList.failed
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const sourceNames = new Map(sources?.map(source => [source.id, source.name]))

  if (memberList.denied || sourceList.denied || entryList.denied) return <p role="alert" className="text-sm">
    {t('family.notAvailable')}{' '}
    <Link to="/family" className="underline">{t('family.title')}</Link>
  </p>
  if (memberList.disconnected || sourceList.disconnected || entryList.disconnected) {
    return <p role="status" className="text-sm">{t('family.errors.offline')}</p>
  }
  if (failed || !sources || !entries || !members) return <TransactionLoadState failed={failed} retry={() => {
    memberList.retry()
    sourceList.retry()
    entryList.retry()
  }} />
  if (!role) return <p role="alert">{t('family.errors.permission')}</p>

  const total = sources.reduce((sum, source) => sum + BigInt(source.balance), 0n)
  const spending = sources.reduce((sum, source) => sum + (source.kind === 'spending' ? BigInt(source.balance) : 0n), 0n)

  return <>
    <Link to="/family" className="inline-flex min-h-11 items-center text-sm underline">{t('family.title')}</Link>
    <header>
      <h1 className="break-words text-2xl font-semibold">{group.name}</h1>
      <p className="text-sm text-muted-foreground">{t(`family.roles.${role}`)}</p>
    </header>
    <dl className="grid grid-cols-2 gap-3">{[
      { label: t('family.total'), amount: total }, { label: t('family.spendingTotal'), amount: spending },
    ].map(({ label, amount }) => <div key={label} className="min-w-0 rounded-xl border bg-card p-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="break-words font-semibold tabular-nums">{formatRupiah(amount)}</dd>
    </div>)}</dl>
    <FamilyPanel title={t('family.sources')}>
      {sources.length ? <ul className="grid gap-3 sm:grid-cols-2">
        {sources.map(source => <li key={source.id} className="min-w-0 space-y-1 rounded-lg border p-3">
          <p className="break-words font-semibold">{source.name}</p>
          <p className="text-sm text-muted-foreground">{t(`family.sourceKinds.${source.kind}`)}</p>
          <p className="break-words tabular-nums">{formatRupiah(source.balance)}</p>
        </li>)}
      </ul> : <p className="text-sm text-muted-foreground">{t('family.noSources')}</p>}
    </FamilyPanel>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {role === 'owner' && <SourceForm id={id} repository={repository} />}
      {role !== 'viewer' && <FamilyTransactionForm id={id} repository={repository} sources={sources} />}
    </div>
    <FamilyPanel title={t('family.history')}>
      {entries.length ? <ul className="divide-y">{entries.map(entry => <li key={entry.id} className="space-y-1 py-3">
        <div className="flex flex-wrap justify-between gap-2 font-medium">
          <span>{t(`transactions.types.${entry.type}`)}</span>
          <span className="tabular-nums">{formatRupiah(entry.amount)}</span>
        </div>
        <p className="break-words text-sm text-muted-foreground">
          {[sourceNames.get(entry.fromId), sourceNames.get(entry.toId)].filter(Boolean).join(' → ')}
        </p>
        {entry.note && <p className="break-words text-sm">{entry.note}</p>}
        <p className="break-all text-xs text-muted-foreground">
          {dateFormat.format(entry.createdAt.toDate())} · {entry.actorEmail}
        </p>
      </li>)}</ul> : <p className="text-sm text-muted-foreground">{t('family.noHistory')}</p>}
    </FamilyPanel>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <FamilyMembers id={id} members={members} owner={role === 'owner'} repository={repository} />
      {role === 'owner' && <FamilyInvites id={id} repository={repository} />}
    </div>
  </>
}

function FamilyContent({ uid, email }: { uid: string; email: string }) {
  const { t } = useTranslation()
  const { id } = useParams()
  const repository = useMemo(() => createFamilyRepository(getFirebase().db, { uid, email }), [uid, email])
  const list = useFamilyList(repository.watchLinks)
  const group = list.items?.find(link => link.id === id)

  return <section className="space-y-4 p-4">
    {!group && <h1 className="text-2xl font-semibold">{t('family.title')}</h1>}
    {list.disconnected ? <p role="status" className="text-sm">{t('family.errors.offline')}</p> : !list.items || list.failed ? <TransactionLoadState failed={list.failed} retry={list.retry} /> :
      group ? <FamilyDetail key={group.id} group={group} uid={uid} repository={repository} /> :
        id ? <p role="status" className="text-sm">{t('family.notAvailable')} <Link to="/family" className="underline">{t('family.title')}</Link></p> :
          <FamilyStart repository={repository} groups={list.items} />}
  </section>
}

export function FamilyPage() {
  const { user } = useAuth()
  return user && <FamilyContent key={user.uid} uid={user.uid} email={user.email} />
}
