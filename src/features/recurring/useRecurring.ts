import { useEffect, useRef, useState } from 'react'
import { useStore } from '@/data/StoreProvider'
import type { RecurringDue, RecurringRule } from '@/data/types'
import { useLocalToday } from '@/lib/useLocalToday'
import { useTransactionData } from '@/features/transactions/useTransactionData'
import { generateDues, recordAutomatic } from './runner'

export function useRecurringData() {
  const store = useStore()
  const [rules, setRules] = useState<RecurringRule[] | null>(null)
  const [dues, setDues] = useState<RecurringDue[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const onError = () => setFailed(true)
    const off = [store.recurring.subscribe(setRules, onError), store.recurringDue.subscribe(setDues, onError)]
    return () => off.forEach(unsubscribe => unsubscribe())
  }, [store])
  return { data: rules && dues ? { rules, dues } : null, failed }
}

/**
 * Keeps recurring schedules up to date while the app is open: creates occurrences that fell due,
 * records automatic ones, and quietly retries automatic changes the server turned away.
 */
export function useRecurringRunner() {
  const store = useStore()
  const today = useLocalToday()
  const { data } = useTransactionData()
  const recurring = useRecurringData().data
  const attempted = useRef(new Set<string>())
  const running = useRef(false)
  const missed = useRef(false)
  const [rerun, setRerun] = useState(0)
  const automaticRules = useRef(new Set<string>())
  useEffect(() => {
    automaticRules.current = new Set(recurring?.rules.filter(rule => rule.mode === 'auto').map(rule => rule.id))
  }, [recurring])

  useEffect(() => {
    if (!data || !recurring) return
    // A change that arrives mid-run is handled by one more run afterwards.
    if (running.current) {
      missed.current = true
      return
    }
    running.current = true
    const state = { ...recurring, wallets: data.wallets, categories: data.categories, ledger: data }
    void (async () => {
      try {
        await generateDues(store, state, today)
        await recordAutomatic(store, state, attempted.current)
      } catch {
        // Writes report their own failures; the next change or app start tries again.
      } finally {
        running.current = false
        if (missed.current) {
          missed.current = false
          setRerun(value => value + 1)
        }
      }
    })()
  }, [store, data, recurring, today, rerun])

  useEffect(() => store.transactions.subscribeRejected(changes => {
    for (const { id, change } of changes) {
      const automatic = !change.remove.length && change.put.length > 0 &&
        change.put.every(item => item.recurringId && automaticRules.current.has(item.recurringId))
      if (!automatic) continue
      store.transactions.dismissRejected(id)
      change.put.forEach(item => attempted.current.delete(item.id))
    }
  }), [store])
}
