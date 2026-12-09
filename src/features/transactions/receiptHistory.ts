import type { Category, Transaction, Wallet } from '@/data/types'
import { keywords, type ReceiptPayment } from './receiptDraft'

const walletNames: Partial<Record<ReceiptPayment, RegExp>> = {
  gopay: /\b(?:go ?pay|gojek)\b/,
  ovo: /\bovo\b/,
  dana: /\bdana\b/,
  shopeepay: /\bshopee ?pay\b/,
  linkaja: /\blink ?aja\b/,
  bca: /\bbca\b/,
  mandiri: /\bmandiri\b/,
  bri: /\bbri\b/,
  bni: /\bbni\b/,
}

/** The one active wallet that matches how the receipt was paid. */
export function walletForPayment(payment: ReceiptPayment | undefined, wallets: Wallet[]) {
  if (!payment) return
  const active = wallets.filter(wallet => !wallet.archived)
  const name = walletNames[payment]
  const matches = name
    ? active.filter(wallet => name.test(keywords(wallet.name)))
    : payment === 'cash' ? active.filter(wallet => wallet.type === 'cash') : []
  if (matches.length === 1) return matches[0].id
}

function mostUsed(ids: (string | undefined)[], allowed: Set<string>) {
  const counts = new Map<string, number>()
  for (const id of ids) if (id && allowed.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1)
  let best: string | undefined
  // ids arrive newest first, so the first id to reach the top count is also the most recent.
  for (const [id, count] of counts) if (!best || count > counts.get(best)!) best = id
  return best
}

/**
 * Category and wallet the user chose for this merchant before. Notes from earlier
 * scans start with the merchant name, so an exact or whole-word match identifies them.
 */
export function suggestFromHistory(merchant: string | undefined, { transactions, categories, wallets }: {
  transactions: Transaction[]
  categories: Category[]
  wallets: Wallet[]
}) {
  const name = keywords(merchant ?? '')
  if (name.length < 3) return {}
  const past = transactions
    .filter(item => item.type === 'expense' && !item.balanceAdjustment && !item.linkedTransferId &&
      // A scanned note reads "Shop: goods", and only the shop part names the merchant.
      (' ' + keywords(item.note.split(': ')[0]) + ' ').includes(' ' + name + ' '))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20)
  const categoryIds = new Set(categories.filter(item => item.type === 'expense' && !item.archived).map(item => item.id))
  const walletIds = new Set(wallets.filter(item => !item.archived).map(item => item.id))
  return {
    categoryId: mostUsed(past.map(item => item.categoryId), categoryIds),
    walletId: mostUsed(past.map(item => item.walletId), walletIds),
  }
}
