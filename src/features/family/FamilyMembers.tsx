import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { TransactionLoadState } from '@/features/transactions/TransactionLoadState'
import { familyField, FamilyNotice, FamilyPanel, familySelect } from './FamilyForms'
import { useFamilyAction, useFamilyList } from './familyHooks'
import type { FamilyMember, FamilyRepository, Invite, InviteRole } from './familyRepository'

export function FamilyMembers({ id, members, owner, repository }: {
  id: string
  members: FamilyMember[]
  owner: boolean
  repository: FamilyRepository
}) {
  const { t } = useTranslation()
  const action = useFamilyAction()
  return <FamilyPanel title={t('family.members')}>
    <ul className="divide-y">
      {members.map(member => <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <span className="min-w-0 break-all text-sm">{member.email}</span>
        {owner && member.role !== 'owner' ? <div className="flex flex-wrap items-center gap-2">
          <select aria-label={t('family.memberRole', { email: member.email })} className={`${familySelect} w-auto`}
            disabled={action.busy} value={member.role}
            onChange={event => {
              const role = event.target.value as InviteRole
              void action.run(() => repository.changeRole(id, member.id, role), 'family.saved')
            }}>
            <option value="editor">{t('family.roles.editor')}</option>
            <option value="viewer">{t('family.roles.viewer')}</option>
          </select>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="ghost" className="h-11 rounded-xl" disabled={action.busy}>{t('family.remove')}</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('family.remove')}</AlertDialogTitle>
                <AlertDialogDescription>{t('family.confirmRemove', { email: member.email })}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
                <AlertDialogAction onClick={() => void action.run(() => repository.removeMember(id, member.id), 'family.saved')}>
                  {t('family.remove')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div> : <span className="text-sm text-muted-foreground">{t(`family.roles.${member.role}`)}</span>}
      </li>)}
    </ul>
    <FamilyNotice action={action} />
  </FamilyPanel>
}

export function FamilyInvites({ id, repository }: { id: string; repository: FamilyRepository }) {
  const { t } = useTranslation()
  const action = useFamilyAction()
  const list = useFamilyList(useCallback((next: (items: Invite[] | null) => void, fail: (error: Error) => void) =>
    repository.watchInvites(id, next, fail), [id, repository]))
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<InviteRole>('editor')
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const pending = list.items?.filter(item => !item.usedBy && item.expiresAt.toMillis() > now) ?? []
  return <FamilyPanel title={t('family.invites')}>
    <p className="text-sm text-muted-foreground">{t('family.inviteHint')}</p>
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={event => {
      event.preventDefault()
      void action.run(async () => {
        await repository.invite(id, email, role)
        setEmail('')
      }, 'family.inviteCreated')
    }}>
      <div className={familyField}><Label htmlFor="family-invite-email">{t('auth.email')}</Label>
        <Input id="family-invite-email" type="email" required maxLength={320} className="h-11 rounded-xl" value={email} onChange={event => setEmail(event.target.value)} />
      </div>
      <div className={familyField}><Label htmlFor="family-invite-role">{t('family.role')}</Label>
        <select id="family-invite-role" className={familySelect} value={role} onChange={event => setRole(event.target.value as InviteRole)}>
          <option value="editor">{t('family.roles.editor')}</option>
          <option value="viewer">{t('family.roles.viewer')}</option>
        </select>
      </div>
      <Button type="submit" className="h-11 justify-self-start rounded-xl" disabled={action.busy}>{t('family.makeInvite')}</Button>
    </form>
    {!list.items || list.failed ? <TransactionLoadState failed={list.failed} retry={list.retry} /> :
      <ul className="space-y-2">{pending.map(invite => <li key={invite.id} className="space-y-2 rounded-xl border p-3">
        <p className="break-all text-sm">{invite.email} · {t(`family.roles.${invite.role}`)}</p>
        <Input aria-label={t('family.codeFor', { email: invite.email })} readOnly value={`${id}/${invite.id}`}
          onFocus={event => event.currentTarget.select()} />
        <Button type="button" variant="ghost" disabled={action.busy} className="h-11 rounded-xl"
          onClick={() => void action.run(() => repository.revokeInvite(id, invite.id), 'family.saved')}>{t('family.revoke')}</Button>
      </li>)}</ul>}
    <FamilyNotice action={action} />
  </FamilyPanel>
}
