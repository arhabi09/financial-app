import { useCallback, useEffect, useState } from 'react'
import { useStore } from '@/data/StoreProvider'
import { DEFAULT_PROFILE } from '@/data/store'
import type { Theme, UserProfile } from '@/data/types'
import { initI18n, LANGUAGES, type Language } from '@/i18n'

type LocalPrefs = { language: Language; theme: Theme }

const PREFS_KEY = 'financial-app:prefs'
const THEMES: Theme[] = ['light', 'dark', 'system']
const DEFAULT_PREFS: LocalPrefs = { language: DEFAULT_PROFILE.language, theme: DEFAULT_PROFILE.theme }

/** Device copy of language/theme so the login screen renders correctly before sign-in. */
export function readLocalPrefs(): LocalPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<LocalPrefs>
    return {
      language: LANGUAGES.includes(raw.language as Language) ? (raw.language as Language) : DEFAULT_PREFS.language,
      theme: THEMES.includes(raw.theme as Theme) ? (raw.theme as Theme) : DEFAULT_PREFS.theme,
    }
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

export function writeLocalPrefs(prefs: LocalPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // Storage can be unavailable (private mode); the profile in Firestore stays the source of truth.
  }
}

/** Toggle the `dark` class on <html>; `system` follows prefers-color-scheme. */
export function applyTheme(theme: Theme): void {
  const dark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
}

/** Apply language + theme to the UI and remember them on this device. */
export async function applyPrefs(prefs: LocalPrefs): Promise<void> {
  await initI18n(prefs.language)
  applyTheme(prefs.theme)
  writeLocalPrefs(prefs)
}

/** Boot-time: apply the device copy before anything is signed in. */
export async function applyLocalPrefs(): Promise<void> {
  await applyPrefs(readLocalPrefs())
}

/** Signed-in settings, stored in users/{uid} and mirrored to this device. */
export function useSettings() {
  const store = useStore()
  const [settings, setSettings] = useState<UserProfile>({ ...DEFAULT_PROFILE, ...readLocalPrefs() })

  useEffect(() => store.profile.subscribe(setSettings), [store])

  const setLanguage = useCallback(
    async (language: Language) => {
      await store.profile.update({ language })
      await applyPrefs({ ...readLocalPrefs(), language })
    },
    [store],
  )

  const setTheme = useCallback(
    async (theme: Theme) => {
      await store.profile.update({ theme })
      await applyPrefs({ ...readLocalPrefs(), theme })
    },
    [store],
  )

  return { settings, setLanguage, setTheme }
}
