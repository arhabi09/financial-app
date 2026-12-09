import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import type { IsoDate, RecurringRule } from '@/data/types'
import { addDays, occurrencesBetween } from './schedule'

/** How far ahead reminders are scheduled; refreshed every time the app opens. */
export const REMINDER_HORIZON_DAYS = 60
const MAX_SCHEDULED = 50
const SETTINGS_KEY = 'financial-app:reminders'

export interface ReminderSettings {
  enabled: boolean
  /** Local hour, 0–23. */
  hour: number
}

export function readReminderSettings(): ReminderSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<ReminderSettings>
    return {
      enabled: saved.enabled ?? true,
      hour: Number.isInteger(saved.hour) && saved.hour! >= 0 && saved.hour! <= 23 ? saved.hour! : 8,
    }
  } catch {
    return { enabled: true, hour: 8 }
  }
}

export function writeReminderSettings(settings: ReminderSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Without storage the defaults apply.
  }
}

export function remindersSupported() {
  return Capacitor.isNativePlatform()
}

/** Asks once for permission to post notifications; true when they may be shown. */
export async function requestReminderPermission() {
  if (!remindersSupported()) return false
  try {
    const status = await LocalNotifications.checkPermissions()
    if (status.display === 'granted') return true
    if (status.display === 'denied') return false
    return (await LocalNotifications.requestPermissions()).display === 'granted'
  } catch {
    return false
  }
}

/** A stable positive 31-bit id, so rescheduling replaces a reminder instead of adding one. */
function notificationId(key: string) {
  let hash = 0
  for (const char of key) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0
  return (hash & 0x7fffffff) || 1
}

export interface PlannedReminder {
  id: number
  at: Date
  rule: RecurringRule
  date: IsoDate
  daysBefore: number
}

/** Reminders still ahead of `now` for the coming weeks, earliest first. */
export function planReminders(rules: RecurringRule[], today: IsoDate, hour: number, now = new Date()): PlannedReminder[] {
  const planned: PlannedReminder[] = []
  for (const rule of rules) {
    const daysBefore = rule.remindDaysBefore
    if (rule.paused || daysBefore === undefined) continue
    for (const { date } of occurrencesBetween(rule, addDays(today, -1), addDays(today, REMINDER_HORIZON_DAYS + daysBefore))) {
      const [year, month, day] = addDays(date, -daysBefore).split('-').map(Number)
      const at = new Date(year, month - 1, day, hour, 0, 0, 0)
      if (at > now) planned.push({ id: notificationId(`${rule.id}|${date}`), at, rule, date, daysBefore })
    }
  }
  return planned.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_SCHEDULED)
}

/** Replaces this app's scheduled reminders with the current plan. Does nothing on the web. */
export async function syncReminders(
  rules: RecurringRule[],
  today: IsoDate,
  text: (reminder: PlannedReminder) => { title: string; body: string },
) {
  if (!remindersSupported()) return
  try {
    const { notifications } = await LocalNotifications.getPending()
    const ours = notifications.filter(item => item.extra?.kind === 'recurring')
    if (ours.length) await LocalNotifications.cancel({ notifications: ours.map(item => ({ id: item.id })) })
    const settings = readReminderSettings()
    if (!settings.enabled || (await LocalNotifications.checkPermissions()).display !== 'granted') return
    const planned = planReminders(rules, today, settings.hour)
    if (!planned.length) return
    await LocalNotifications.schedule({
      notifications: planned.map(reminder => ({
        id: reminder.id,
        ...text(reminder),
        schedule: { at: reminder.at, allowWhileIdle: true },
        extra: { kind: 'recurring', ruleId: reminder.rule.id, date: reminder.date },
      })),
    })
  } catch {
    // Reminders are a convenience; the Due list in the app still shows every occurrence.
  }
}
