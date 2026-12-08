import { ChevronRight, FileUp, Tag, Users, Wallet } from 'lucide-react'
import { Link } from 'react-router'
import { useEffect, useState } from 'react'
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
import { useSettings } from '@/features/settings/useSettings'
import { authErrorKey, googleWasCancelled } from '@/features/auth/authErrors'
import type { Language } from '@/i18n'

// Language names are shown in their own language, so they are not translated.
const LANGUAGE_OPTIONS: Array<{ value: Language; label: string }> = [
  { value: 'id', label: 'Bahasa Indonesia' },
  { value: 'en', label: 'English' },
]

const THEME_OPTIONS: Array<{ value: Theme; labelKey: string }> = [
  { value: 'light', labelKey: 'settings.themeLight' },
  { value: 'dark', labelKey: 'settings.themeDark' },
  { value: 'system', labelKey: 'settings.themeSystem' },
]

function OptionGroup<T extends string>({
  title,
  name,
  value,
  options,
  onChange,
}: {
  title: string
  name: string
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="space-y-3 rounded-xl border p-4">
      <legend className="px-1 text-sm font-medium text-muted-foreground">{title}</legend>
      <RadioGroup value={value} onValueChange={(v) => onChange(v as T)}>
        {options.map((o) => (
          <div key={o.value} className="flex min-h-11 items-center gap-3">
            <RadioGroupItem value={o.value} id={`${name}-${o.value}`} />
            <Label htmlFor={`${name}-${o.value}`} className="flex-1 text-base">
              {o.label}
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
    <section className="space-y-3 rounded-xl border p-4" aria-labelledby="account-title">
      <h2 id="account-title" className="text-sm font-medium text-muted-foreground">
        {t('account.title')}
      </h2>
      <div>
        <p className="text-sm text-muted-foreground">{t('account.signedInAs')}</p>
        <p className="font-medium break-all">{user?.email}</p>
      </div>
      {user?.googleLinked ? <p className="text-sm text-muted-foreground">{t('auth.googleLinked')}</p> :
        <Button type="button" variant="outline" className="h-11 w-full" disabled={linking} onClick={() => void connectGoogle()}>
          {t('auth.googleLink')}
        </Button>}
      {linkError && <p role="alert" className="text-sm text-destructive">{t(linkError)}</p>}
      <p className={pending ? 'text-sm text-amber-600 dark:text-amber-400' : 'text-sm text-muted-foreground'}>
        {t(pending ? 'account.pending' : 'account.synced')}
      </p>
      <Button
        variant="outline"
        disabled={linking}
        className="h-11 w-full"
        onClick={() => (pending ? setConfirming(true) : void signOut())}
      >
        {t('account.signOut')}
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
  const { settings, setLanguage, setTheme } = useSettings()

  return (
    <section className="space-y-4 p-4">
      <h1 className="text-2xl font-semibold">{t('page.more')}</h1>
      <div className="grid gap-3 sm:grid-cols-2">
        {([
          ['/more/wallets', 'manage.title.wallets', Wallet],
          ['/family', 'family.title', Users],
          ['/more/categories', 'manage.title.categories', Tag],
          ['/more/import', 'import.title', FileUp],
        ] as const).map(([to, label, Icon]) => (
          <Link key={to} to={to} className="flex min-h-14 items-center gap-3 rounded-xl border px-4 font-medium hover:bg-accent">
            <Icon size={20} aria-hidden="true" />
            <span className="flex-1">{t(label)}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        ))}
      </div>
      <OptionGroup
        title={t('settings.language')}
        name="language"
        value={settings.language}
        options={LANGUAGE_OPTIONS}
        onChange={setLanguage}
      />
      <OptionGroup
        title={t('settings.theme')}
        name="theme"
        value={settings.theme}
        options={THEME_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) }))}
        onChange={setTheme}
      />
      <AccountSection />
    </section>
  )
}
