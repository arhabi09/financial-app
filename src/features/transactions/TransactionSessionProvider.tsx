import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useStore } from '@/data/StoreProvider'
import type { Transaction } from '@/data/types'
import { TransactionSession, type ListSnapshot } from './transactionSession'
import { useTransactionData } from './useTransactionData'
import { checkBalances } from './ledger'

export function TransactionSessionProvider({ children }: { children: ReactNode }) {
  const [history] = useState(() => new Map<string, ListSnapshot>())
  const [removed, setRemoved] = useState<Transaction[]>([])
  const dismiss = useCallback(() => setRemoved(current => current === removed ? [] : current), [removed])
  return <TransactionSession.Provider value={{ history, deleted: setRemoved }}>
    {children}
    {!!removed.length && <UndoDeletion key={removed[0].id} items={removed} dismiss={dismiss} />}
  </TransactionSession.Provider>
}

function UndoDeletion({ items, dismiss }: { items: Transaction[]; dismiss(): void }) {
  const { t } = useTranslation()
  const store = useStore()
  const { data, failed } = useTransactionData()
  const lock = useRef(false)
  const [error, setError] = useState(false)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (saving) return
    const timer = window.setTimeout(dismiss, 8000)
    return () => window.clearTimeout(timer)
  }, [items, saving, dismiss])

  async function undo() {
    if (!data || lock.current) return
    const change = { put: items, remove: [] }
    if (items.some(item => data.items.some(other => other.id === item.id) ||
      !data.wallets.some(w => w.id === item.walletId) ||
      (item.toWalletId && !data.wallets.some(w => w.id === item.toWalletId))) ||
      checkBalances(data.wallets, data.items, change)) return setError(true)
    lock.current = true
    setSaving(true)
    try {
      await store.transactions.commit(data.revision, change)
      dismiss()
    } catch {
      setError(true)
    } finally {
      lock.current = false
      setSaving(false)
    }
  }

  return <div role="status" className="fixed inset-x-4 bottom-[calc(9.5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-2xl bg-foreground px-4 py-1 text-sm text-background shadow-lg md:bottom-6">
    {t(error || failed ? 'ux.undoFailed' : 'ux.deleted')}
    <button type="button" className="min-h-11 shrink-0 font-bold underline" disabled={!data || saving || failed} onClick={() => void undo()}>{t('ux.undo')}</button>
  </div>
}
