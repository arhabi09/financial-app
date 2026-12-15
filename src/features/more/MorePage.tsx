import {
  ChevronRight, FileSpreadsheet, Globe, LogOut, Monitor, Moon, Repeat, Sun, Tags, UserRound, Users, Wallet,
  type LucideIcon,
} from 'lucide-react'
import { Capacitor } from '@capacitor/core'
import { Link } from 'react-router'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/auth/AuthProvider'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useStore } from '@/data/StoreProvider'
import type { Theme } from '@/data/types'
import { ReminderSettings } from '@/features/recurring/ReminderSettings'
import { WidgetSetting } from '@/features/transactions/QuickAndroid'
import { ReceiptPrivacySettings } from '@/features/transactions/ReceiptPrivacySettings'
import { useSettings } from '@/features/settings/useSettings'
import { authErrorKey, googleWasCancelled } from '@/features/auth/authErrors'
import type { Language } from '@/i18n'

// Language names are shown in their own language, so they are not translated.
const LANGUAGE_OPTIONS: Array<{ value: Language; label: string }> = [
  { value: 'id', label: 'Bahasa Indonesia' },
  { value: 'en', label: 'English' },
]

const THEME_OPTIONS: Array<{ value: Theme; labelKey: string; icon: LucideIcon }> = [
  { value: 'light', labelKey: 'settings.themeLight', icon: Sun },
  { value: 'dark', labelKey: 'settings.themeDark', icon: Moon },
  { value: 'system', labelKey: 'settings.themeSystem', icon: Monitor },
]

const FINANCE_LINKS = [
  ['/more/wallets', 'manage.title.wallets', 'settings.walletHint', Wallet, 'bg-primary-soft text-primary-ink'],
  ['/more/categories', 'manage.title.categories', 'settings.categoryHint', Tags, 'bg-expense-soft text-expense-ink'],
  ['/more/recurring', 'recurring.title', 'recurring.hint', Repeat, 'bg-income-soft text-income-ink'],
  ['/family', 'family.title', 'settings.familyHint', Users, 'bg-lavender-soft text-lavender-ink'],
] as const

const DATA_LINKS = [
  ['/more/import', 'import.title', 'settings.importHint', FileSpreadsheet, 'bg-income-soft text-income-ink'],
] as const

function IconTile({ icon: Icon, className }: { icon: LucideIcon; className: string }) {
  return <span className={`grid size-[2.625rem] shrink-0 place-items-center rounded-2xl ${className}`}>
    <Icon className="size-5" aria-hidden="true" />
  </span>
}

function LinkGroup({ title, items }: {
  title: string
  items: readonly (readonly [string, string, string, LucideIcon, string])[]
}) {
  const { t } = useTranslation()
  const groupId = useId()
  return <section className="space-y-1.5">
    <h2 className="text-lg font-bold tracking-tight">{title}</h2>
    <ul className="divide-y rounded-2xl border bg-card px-3">
      {items.map(([to, label, hint, icon, colors]) => <li key={to}>
        <Link to={to} aria-labelledby={`${groupId}-${label}`} aria-describedby={`${groupId}-${hint}`}
          className="flex min-h-[3.875rem] items-center gap-3 rounded-xl py-2.5 hover:bg-muted/60 focus-visible:outline-2">
          <IconTile icon={icon} className={colors} />
          <span className="min-w-0 flex-1">
            <span id={`${groupId}-${label}`} className="block wrap-anywhere font-bold">{t(label)}</span>
            <span id={`${groupId}-${hint}`} className="block text-xs text-muted-foreground">{t(hint)}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      </li>)}
    </ul>
  </section>
}

function OptionGroup<T extends string>({
  title,
  name,
  icon,
  value,
  options,
  onChange,
}: {
  title: string
  name: string
  icon: LucideIcon
  value: T
  options: Array<{ value: T; label: string; icon?: LucideIcon }>
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="min-w-0 rounded-2xl border bg-card p-3" aria-labelledby={`settings-${name}-label`}>
      <div className="flex items-center gap-3">
        <IconTile icon={icon} className="bg-lavender-soft text-lavender-ink" />
        <div>
          <p id={`settings-${name}-label`} className="font-bold">{title}</p>
          <p className="text-xs text-muted-foreground">{options.find(option => option.value === value)?.label}</p>
        </div>
      </div>
      <RadioGroup value={value} onValueChange={(v) => onChange(v as T)} aria-labelledby={`settings-${name}-label`}
        className="mt-3 flex flex-wrap gap-1 rounded-xl bg-muted/75 p-1">
        {options.map(({ value: option, label, icon: OptionIcon }) => (
          <div key={option} className="relative flex min-w-fit flex-1 items-center rounded-lg has-data-[state=checked]:bg-primary-soft has-data-[state=checked]:text-primary-ink has-focus-visible:ring-2 has-focus-visible:ring-ring">
            <RadioGroupItem value={option} id={`${name}-${option}`} className="sr-only" />
            <Label htmlFor={`${name}-${option}`} className="min-h-11 flex-1 cursor-pointer justify-center gap-1.5 px-2 text-xs font-semibold">
              {OptionIcon && <OptionIcon className="size-3.5 shrink-0" aria-hidden="true" />}
              {label}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </fieldset>
  )
}

function AccountSection() {
  const { t } = useTranslation()
  const { user, signOut, linkGoogle } = useAuth()
  const store = useStore()
  const [pending, setPending] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [linking, setLinking] = useState(false)
  const [linkError, setLinkError] = useState('')

  async function connectGoogle() {
    setLinking(true)
    setLinkError('')
    try {
      await linkGoogle()
    } catch (error) {
      if (!googleWasCancelled(error)) setLinkError(authErrorKey(error))
    } finally {
      setLinking(false)
    }
  }

  useEffect(() => store.subscribePending(setPending), [store])

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-3.5" aria-labelledby="account-title">
      <h2 id="account-title" className="text-lg font-bold tracking-tight">
        {t('account.title')}
      </h2>
      {user?.googleLinked ? <p className="text-sm text-muted-foreground">{t('auth.googleLinked')}</p> :
        <Button type="button" variant="outline" className="h-11 w-full rounded-xl" disabled={linking} onClick={() => void connectGoogle()}>
          {t('auth.googleLink')}
        </Button>}
      {linkError && <p role="alert" className="text-sm text-destructive">{t(linkError)}</p>}
      <p className={pending ? 'text-sm text-amber-600 dark:text-amber-400' : 'text-sm text-muted-foreground'}>
        {t(pending ? 'account.pending' : 'account.synced')}
      </p>
      <Button
        variant="outline"
        disabled={linking}
        className="h-11 w-full rounded-xl"
        onClick={() => (pending ? setConfirming(true) : void signOut())}
      >
        <LogOut aria-hidden="true" />{t('account.signOut')}
      </Button>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('account.signOutPendingTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('account.signOutPendingConfirm')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void signOut()}>{t('account.signOutAnyway')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

export function MorePage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { settings, setLanguage, setTheme } = useSettings()

  return (
    <section className="mx-auto max-w-2xl space-y-4 px-5 py-4">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">{t('page.more')}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('settings.moreSubtitle')}</p>
      </header>
      <div className="flex min-h-[4.875rem] items-center gap-3 rounded-2xl bg-primary-soft p-4">
        <IconTile icon={UserRound} className="bg-primary-soft text-primary-ink" />
        <div className="min-w-0">
          <p className="wrap-anywhere font-bold">{user?.email}</p>
          <p className="text-xs text-muted-foreground">{t('settings.personalSpace')}</p>
        </div>
      </div>
      <LinkGroup title={t('settings.finance')} items={FINANCE_LINKS} />
      <LinkGroup title={t('settings.data')} items={DATA_LINKS} />
      <section className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight">{t('settings.appearance')}</h2>
        <OptionGroup
          title={t('settings.theme')}
          name="theme"
          icon={Moon}
          value={settings.theme}
          options={THEME_OPTIONS.map(({ value, labelKey, icon }) => ({ value, label: t(labelKey), icon }))}
          onChange={setTheme}
        />
        <OptionGroup
          title={t('settings.language')}
          name="language"
          icon={Globe}
          value={settings.language}
          options={LANGUAGE_OPTIONS}
          onChange={setLanguage}
        />
      </section>
      <ReminderSettings />
      {user && Capacitor.getPlatform() === 'android' && <><WidgetSetting uid={user.uid}/><ReceiptPrivacySettings key={user.uid} uid={user.uid} /></>}
      <AccountSection />
    </section>
  )
}
