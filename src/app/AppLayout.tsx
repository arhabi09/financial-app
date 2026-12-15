import { TransactionSessionProvider } from '@/features/transactions/TransactionSessionProvider'
import { QuickAndroid } from '@/features/transactions/QuickAndroid'
import { Capacitor } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useStore } from '@/data/StoreProvider'
import { Outlet, useMatches } from 'react-router'
import { RecurringRunner } from '@/features/recurring/RecurringRunner'
import { AppNav } from './AppNav'

export function AppLayout() {
  const hideMobileNav = useMatches().some(match => (match.handle as { hideMobileNav?: boolean } | undefined)?.hideMobileNav)
  const store = useStore()
  const { t } = useTranslation()
  const [writeError, setWriteError] = useState(false)
  useEffect(() => store.onWriteError(() => setWriteError(true)), [store])

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-background pt-[env(safe-area-inset-top)] text-foreground md:max-w-none md:pl-60">
      <main className={hideMobileNav
        ? 'flex-1 pb-[env(safe-area-inset-bottom)] md:pb-0'
        : 'flex-1 pb-[calc(10rem+env(safe-area-inset-bottom))] md:pb-24'}>
        <div className="md:mx-auto md:max-w-5xl md:px-4 md:py-6">
          {writeError && <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-lg border p-3">
            <p role="alert" className="text-sm text-destructive">{t('manage.syncFailed')}</p>
            <Button type="button" variant="outline" onClick={() => setWriteError(false)}>{t('manage.dismiss')}</Button>
          </div>}
          <TransactionSessionProvider><Outlet /></TransactionSessionProvider>
        </div>
      </main>
      <RecurringRunner />
      {Capacitor.getPlatform() === 'android' && <QuickAndroid />}
      <AppNav secondaryPage={hideMobileNav} />
    </div>
  )
}
