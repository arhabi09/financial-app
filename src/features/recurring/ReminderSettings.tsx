import { Bell } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Label } from '@/components/ui/label'
import { readReminderSettings, remindersSupported, requestReminderPermission, writeReminderSettings, type ReminderSettings as Settings } from './reminders'

/** Reminder switch and hour for this device. Notifications exist only in the Android app. */
export function ReminderSettings({ onChange }: { onChange?(): void }) {
  const { t } = useTranslation()
  const [settings, setSettings] = useState(readReminderSettings)
  const [denied, setDenied] = useState(false)
  const supported = remindersSupported()

  async function update(next: Settings) {
    setSettings(next)
    writeReminderSettings(next)
    if (next.enabled && !settings.enabled) setDenied(!(await requestReminderPermission()))
    onChange?.()
  }

  return <section className="space-y-2">
    <h2 className="text-lg font-bold tracking-tight">{t('recurring.settingsTitle')}</h2>
    <div className="space-y-3 rounded-2xl border bg-card p-4">
      {!supported ? <p className="text-sm text-muted-foreground">{t('recurring.webOnlyInApp')}</p> : <>
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <span className="grid size-[2.625rem] shrink-0 place-items-center rounded-2xl bg-primary-soft text-primary-ink"><Bell className="size-5" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1 text-sm font-semibold">{t('recurring.remindersOn')}</span>
          <input type="checkbox" role="switch" className="size-5 accent-primary" checked={settings.enabled}
            onChange={event => void update({ ...settings, enabled: event.target.checked })} />
        </label>
        <div className="space-y-1.5">
          <Label htmlFor="reminder-hour" className="font-semibold">{t('recurring.reminderHour')}</Label>
          <select id="reminder-hour" disabled={!settings.enabled} value={settings.hour}
            className="h-12 w-full rounded-xl border border-border bg-card px-3 text-base font-medium sm:text-sm"
            onChange={event => void update({ ...settings, hour: Number(event.target.value) })}>
            {Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour}>{String(hour).padStart(2, '0')}.00</option>)}
          </select>
        </div>
        {denied && <p role="alert" className="text-sm text-destructive">{t('recurring.permissionDenied')}</p>}
      </>}
    </div>
  </section>
}
