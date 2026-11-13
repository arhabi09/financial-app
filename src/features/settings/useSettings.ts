import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback } from 'react'
import { db } from '@/db/db'
import type { Settings, Theme } from '@/db/types'
import { initI18n, type Language } from '@/i18n'

export const DEFAULT_SETTINGS: Settings = { key: 'app', language: 'id', theme: 'system' }

export async function loadSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await db.settings.get('app')) }
}

async function saveSettings(patch: Partial<Omit<Settings, 'key'>>): Promise<void> {
  await db.settings.put({ ...(await loadSettings()), ...patch })
}

/** Toggle the `dark` class on <html>; `system` follows prefers-color-scheme. */
export function applyTheme(theme: Theme): void {
  const dark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
}

export function useSettings() {
  const stored = useLiveQuery(() => db.settings.get('app'))
  const settings: Settings = { ...DEFAULT_SETTINGS, ...stored }

  const setLanguage = useCallback(async (language: Language) => {
    await saveSettings({ language })
    await initI18n(language)
  }, [])

  const setTheme = useCallback(async (theme: Theme) => {
    await saveSettings({ theme })
    applyTheme(theme)
  }, [])

  return { settings, setLanguage, setTheme }
}
