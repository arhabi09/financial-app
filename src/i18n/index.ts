import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from '@/locales/en.json'
import id from '@/locales/id.json'

export type Language = 'id' | 'en'

export const LANGUAGES: Language[] = ['id', 'en']

/** Initialise i18next with bundled (offline) resources. Safe to call more than once. */
export async function initI18n(lang: Language): Promise<void> {
  if (i18n.isInitialized) {
    await i18n.changeLanguage(lang)
  } else {
    await i18n.use(initReactI18next).init({
      resources: { id: { translation: id }, en: { translation: en } },
      lng: lang,
      fallbackLng: 'id',
      interpolation: { escapeValue: false },
    })
  }
  document.documentElement.lang = lang
}

export { i18n }
