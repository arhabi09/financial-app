import type { Language } from '@/i18n'

const LOCALES: Record<Language, string> = { id: 'id-ID', en: 'en-US' }

/** Format a `YYYY-MM-DD` date in the given language, parsed as a local date (no UTC shift). */
export function formatDate(iso: string, lang: Language, style: 'short' | 'long'): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(0)
  date.setFullYear(y, m - 1, d)
  date.setHours(12, 0, 0, 0)
  return new Intl.DateTimeFormat(LOCALES[lang], {
    day: 'numeric',
    month: style,
    year: 'numeric',
  }).format(date)
}

export function localToday() {
  const date = new Date()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}
