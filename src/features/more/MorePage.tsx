import { useTranslation } from 'react-i18next'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import type { Theme } from '@/db/types'
import { useSettings } from '@/features/settings/useSettings'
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

export function MorePage() {
  const { t } = useTranslation()
  const { settings, setLanguage, setTheme } = useSettings()

  return (
    <section className="space-y-4 p-4">
      <h1 className="text-2xl font-semibold">{t('page.more')}</h1>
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
    </section>
  )
}
