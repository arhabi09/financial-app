import { Copy, Ellipsis, Pencil, Trash2 } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { useStore } from '@/data/StoreProvider'
import type { Transaction } from '@/data/types'
import { checkBalances, removeTransaction } from './ledger'
import { useTransactionSession } from './transactionSession'
import type { TransactionData } from './useTransactionData'

export function TransactionActions({ item, data, children }: { item: Transaction; data: TransactionData; children: ReactNode }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const start = useRef<{ x: number; y: number } | null>(null)
  const [error, setError] = useState('')
  const busy = useRef(false)
  const store = useStore()
  const { deleted } = useTransactionSession()
  const id = item.linkedTransferId ?? item.id
  const original = item.linkedTransferId ? data.items.find(entry => entry.id === id) : item

  async function remove() {
    if (busy.current || !original) return
    const change = removeTransaction(id, data.items)
    const issue = checkBalances(data.wallets, data.items, change)
    if (issue) return setError(t('ux.blockDelete'))
    busy.current = true
    try {
      await store.transactions.commit(data.revision, change)
      deleted(data.items.filter(row => change.remove.includes(row.id)))
    } catch {
      setError(t('manage.writeFailed'))
      busy.current = false
    }
  }

  return <li className="touch-pan-y" onTouchStart={event => {
    const touch = event.touches[0]
    start.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null
  }} onTouchEnd={event => {
    const end = event.changedTouches[0]
    const point = start.current
    start.current = null
    if (!point || !end) return
    const x = end.clientX - point.x
    if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(end.clientY - point.y) * 1.5) setOpen(x < 0)
  }}>
    <div className="flex items-center">
      {children}
      <button type="button" aria-label={t('ux.actions')} aria-expanded={open} onClick={() => setOpen(!open)}
        className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-muted">
        <Ellipsis size={18} />
      </button>
    </div>
    {open && original && <div className="flex flex-wrap items-center justify-evenly gap-1 rounded-xl bg-muted px-1 text-xs font-semibold">
      <Link to={`/transactions/${encodeURIComponent(id)}/edit`} state={{ from: '/transactions' }} className="inline-flex min-h-11 items-center gap-1">
        <Pencil size={15} />{t('quick.edit')}
      </Link>
      {!original.balanceAdjustment && <Link to="/transactions/new" state={{ from: '/transactions', duplicate: id }} className="inline-flex min-h-11 items-center gap-1">
        <Copy size={15} />{t('ux.duplicate')}
      </Link>}
      <AlertDialog>
        <AlertDialogTrigger className="inline-flex min-h-11 items-center gap-1 text-destructive">
          <Trash2 size={15} />{t('transactions.confirmDelete')}
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('transactions.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t(original.type === 'transfer' ? 'transactions.deleteTransfer' : 'transactions.deleteBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void remove()}>{t('transactions.confirmDelete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>}
    {error && <p role="alert" className="px-3 py-2 text-sm text-destructive">{error}</p>}
  </li>
}
