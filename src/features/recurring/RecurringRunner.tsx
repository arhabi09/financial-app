import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocalToday } from '@/lib/useLocalToday'
import { formatRupiah } from '@/lib/money'
import { useTransactionData } from '@/features/transactions/useTransactionData'
import { syncReminders } from './reminders'
import { ruleName } from './recurringText'
import { useRecurringData, useRecurringRunner } from './useRecurring'

/** Runs recurring schedules and keeps this device's reminders in step with them. Renders nothing. */
export function RecurringRunner() {
  const { t } = useTranslation()
  const today = useLocalToday()
  const { data } = useTransactionData()
  const rules = useRecurringData().data?.rules
  useRecurringRunner()

  useEffect(() => {
    if (!rules || !data) return
    void syncReminders(rules, today, reminder => ({
      title: t(reminder.daysBefore === 0 ? 'recurring.notifyToday' : 'recurring.notifySoon', {
        name: ruleName(reminder.rule, data.wallets, data.categories, t), count: reminder.daysBefore,
      }),
      body: t('recurring.notifyBody', { amount: formatRupiah(reminder.rule.amount) }),
    }))
  }, [rules, data?.wallets, data?.categories, today, t]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
