import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useStore } from '@/data/StoreProvider'
import type { DataStore } from '@/data/store'
import { applyPrefs } from '@/features/settings/useSettings'
import { FullScreenSpinner } from './AuthProvider'

/**
 * Seed default categories on first sign-in, then apply the profile's language/theme.
 * Seeding needs the server, so it is skipped when the (possibly cached) profile is already
 * seeded — that keeps the app usable offline after the first sign-in.
 */
export async function prepareSession(store: DataStore): Promise<void> {
  let profile = await store.profile.get()
  if (!profile.seededAt) {
    await store.seedDefaults()
    profile = await store.profile.get()
  }
  await applyPrefs({ language: profile.language, theme: profile.theme })
}

export function SessionGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const store = useStore()
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')

  const prepare = useCallback(
    () =>
      prepareSession(store).then(
        () => setState('ready'),
        () => setState('failed'),
      ),
    [store],
  )

  useEffect(() => {
    void prepare()
  }, [prepare])

  const retry = () => {
    setState('loading')
    void prepare()
  }

  if (state === 'loading') return <FullScreenSpinner />
  if (state === 'failed') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p role="alert">{t('auth.seedFailed')}</p>
        <Button className="h-11" onClick={retry}>
          {t('common.retry')}
        </Button>
      </div>
    )
  }
  return children
}
