import { ArrowDownLeft, ArrowLeft, ArrowRightLeft, ArrowUpRight, ChevronRight, Plus, Users } from 'lucide-react'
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

const backClass = 'inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground'
const headingClass = 'text-[1.875rem] leading-tight font-bold tracking-tight'
const familyTile = 'grid size-10 shrink-0 place-items-center rounded-2xl bg-lavender-soft text-lavender-ink'
const activity = {
  income: { Icon: ArrowDownLeft, colors: 'bg-income-soft text-income-ink', sign: '+' },
  expense: { Icon: ArrowUpRight, colors: 'bg-expense-soft text-expense-ink', sign: '−' },
  transfer: { Icon: ArrowRightLeft, colors: 'bg-primary-soft text-primary-ink', sign: '' },
}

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
        <Link to={`/family/${group.id}`} className="flex min-h-16 min-w-0 items-center gap-3 rounded-2xl border bg-card p-3 hover:bg-muted">
          <span className={familyTile}><Users size={18} aria-hidden="true" /></span>
          <span className="min-w-0 flex-1 break-words font-semibold">{group.name}</span>
          <ChevronRight size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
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
            <Input id="family-name" required maxLength={80} className="h-11 rounded-xl" value={name} onChange={event => setName(event.target.value)} />
          </div>
          <Button type="submit" disabled={create.busy} className="h-11 rounded-xl">{t('family.create')}</Button>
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
            <Input id="family-code" required className="h-11 rounded-xl" value={code} autoCapitalize="none" autoComplete="off"
              onChange={event => setCode(event.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={join.busy} className="h-11 rounded-xl">{t('family.join')}</Button>
            <Button type="button" variant="outline" disabled={join.busy} className="h-11 rounded-xl" onClick={() => void join.run(async () => {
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
    <header className="space-y-1">
      <h1 className={headingClass}>{t('family.title')}</h1>
      <p className="text-sm text-muted-foreground">{t('family.description')}</p>
    </header>
    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-lavender-soft p-3 text-lavender-ink">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card/65"><Users size={19} aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <h2 className="break-words font-bold text-foreground">{group.name}</h2>
        <p className="text-xs">{t('family.memberCount', { count: members.length })}</p>
      </div>
      <span className="rounded-lg bg-card/65 px-2 py-1 text-xs font-semibold">{t(`family.roles.${role}`)}</span>
    </div>
    <section className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h2 className="text-lg font-bold tracking-tight">{t('family.sources')}</h2>
        <p className="break-words font-semibold text-lavender-ink tabular-nums">
          <span className="sr-only">{t('family.total')} </span>{formatRupiah(total)}
        </p>
      </div>
      <div className="rounded-2xl border bg-card px-3">
        {sources.length ? <ul className="divide-y">
          {sources.map(source => <li key={source.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
            <div className="min-w-0 flex-1 basis-28">
              <p className="break-words text-sm font-semibold">{source.name}</p>
              <p className="text-xs text-muted-foreground">{t(`family.sourceKinds.${source.kind}`)}</p>
            </div>
            <p className="break-words text-sm tabular-nums">{formatRupiah(source.balance)}</p>
          </li>)}
        </ul> : <p className="py-3 text-sm text-muted-foreground">{t('family.noSources')}</p>}
      </div>
      {sources.length > 0 && <dl className="flex flex-wrap justify-between gap-2 px-1 text-sm">
        <dt className="text-muted-foreground">{t('family.spendingTotal')}</dt>
        <dd className="tabular-nums">{formatRupiah(spending)}</dd>
      </dl>}
    </section>
    <section className="space-y-2">
      <h2 className="text-lg font-bold tracking-tight">{t('family.history')}</h2>
      {entries.length ? <ul className="divide-y rounded-2xl border bg-card px-3">{entries.map(entry => {
        const { Icon, colors, sign } = activity[entry.type]
        return <li key={entry.id} className="flex items-start gap-3 py-2.5">
          <span className={`grid size-10 shrink-0 place-items-center rounded-2xl ${colors}`}><Icon size={18} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
              <p className="break-words font-semibold">{entry.note || t(`transactions.types.${entry.type}`)}</p>
              <p className={`break-words font-medium tabular-nums ${entry.type === 'income' ? 'text-income-ink' : ''}`}>{sign}{formatRupiah(entry.amount)}</p>
            </div>
            <p className="break-words text-xs text-muted-foreground">
              {[entry.note && t(`transactions.types.${entry.type}`), [sourceNames.get(entry.fromId), sourceNames.get(entry.toId)].filter(Boolean).join(' → ')].filter(Boolean).join(' · ')}
            </p>
            <p className="break-all text-xs text-muted-foreground">
              {dateFormat.format(entry.createdAt.toDate())} · {entry.actorEmail}
            </p>
          </div>
        </li>
      })}</ul> : <p className="rounded-2xl border bg-card p-3 text-sm text-muted-foreground">{t('family.noHistory')}</p>}
    </section>
    {role !== 'viewer' && sources.length > 0 && <details className="group space-y-3">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-center gap-2 rounded-2xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        {t('family.record')}<Plus size={17} className="group-open:rotate-45" aria-hidden="true" />
      </summary>
      <FamilyTransactionForm id={id} repository={repository} sources={sources} />
    </details>}
    {role === 'owner' && <SourceForm id={id} repository={repository} />}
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

  return <section className="mx-auto max-w-3xl space-y-4 px-5 py-4">
    {group && <div><Link to="/family" className={backClass}>
      <ArrowLeft size={18} aria-hidden="true" />{t('family.title')}
    </Link></div>}
    {!group && <>
      <div><Link to="/more" className={backClass}>
        <ArrowLeft size={18} aria-hidden="true" />{t('page.more')}
      </Link></div>
      <header className="space-y-1">
        <h1 className={headingClass}>{t('family.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('family.description')}</p>
      </header>
    </>}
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
