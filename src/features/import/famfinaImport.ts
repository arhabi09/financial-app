import type { LedgerImport } from '@/data/store'
import type { Category, Transaction, TransactionType, Wallet } from '@/data/types'
import id from '@/locales/id.json'
import en from '@/locales/en.json'
import { checkBalances } from '@/features/transactions/ledger'

const headers = ['tanggal', 'jam', 'rekening', 'kategori', 'judul', 'jumlah', 'jenis transaksi']
const types = new Map<string, TransactionType>([
  ['pemasukan', 'income'], ['pengeluaran', 'expense'], ['pindah saldo', 'transfer'],
])
const maxWrites = 500
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const key = (value: string) => value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()

export class ImportError extends Error {
  readonly details: Record<string, string | number>

  constructor(code: string, details: Record<string, string | number> = {}) {
    super(code)
    this.details = details
  }
}

type ImportRow = {
  row: number
  date: string
  time: string
  amount: number
  type: TransactionType
  from: string
  to: string
  category: string
  note: string
  correction: boolean
}

function readDate(value: unknown): string {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(0, 10)
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text(value))
  if (!parts) return ''
  const [, day, month, year] = parts
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const date = new Date(iso)
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso) ? iso : ''
}

function readTime(value: unknown): string {
  if (value === null || value === undefined || value === '') return '00:00:00'
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(11, 19)
  if (typeof value === 'number' && value >= 0 && value < 1) {
    return new Date(Math.min(Math.round(value * 86_400), 86_399) * 1000).toISOString().slice(11, 19)
  }
  const parts = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(text(value))
  return parts ? `${parts[1].padStart(2, '0')}:${parts[2]}:${parts[3] ?? '00'}` : ''
}

export function parseFamfinaRows(rows: ReadonlyArray<ReadonlyArray<unknown>>): ImportRow[] {
  const headerIndex = rows.findIndex(row => headers.every(label => row.some(cell => key(text(cell)) === label)))
  if (headerIndex < 0) throw new ImportError('format')
  const columns = headers.map(label => rows[headerIndex].findIndex(cell => key(text(cell)) === label))
  const transactions: ImportRow[] = []
  for (let index = headerIndex + 1; index < rows.length; index++) {
    const values = columns.map(column => rows[index][column])
    if (values.every(cell => cell == null || cell === '')) continue
    const [rawDate, rawTime, account, category, title, rawAmount, rawType] = values
    const row = index + 1
    const date = readDate(rawDate)
    const time = readTime(rawTime)
    if (!date || !time) throw new ImportError('rowDate', { row })
    const amount = typeof rawAmount === 'number' ? rawAmount :
      /^-?\d+$/.test(text(rawAmount)) ? Number(rawAmount) : NaN
    const kind = key(text(rawType))
    const correction = kind === 'koreksi saldo'
    const type = correction ? (amount < 0 ? 'expense' : 'income') : types.get(kind)
    if (!type) throw new ImportError('rowType', { row })
    if (!Number.isSafeInteger(amount) || amount === 0 || (amount < 0 && type !== 'expense')) {
      throw new ImportError('rowAmount', { row })
    }
    const accounts = type === 'transfer' ? text(account).split(/\s*(?:→|->)\s*/) : [text(account)]
    const [from, to = ''] = accounts
    if (!from || (type === 'transfer' && (accounts.length !== 2 || !to || key(from) === key(to)))) {
      throw new ImportError('rowWallet', { row })
    }
    const categoryName = text(category)
    transactions.push({
      row, date, time, type, from, to, correction, amount: Math.abs(amount),
      category: type === 'transfer' ? '' : correction ? 'Koreksi Saldo' :
        categoryName && categoryName !== '-' ? categoryName : type === 'income' ? id.category.otherIncome : id.category.otherExpense,
      note: text(title) === '-' ? '' : text(title),
    })
    if (transactions.length > maxWrites) throw new ImportError('tooMany')
  }
  if (!transactions.length) throw new ImportError('empty')
  return transactions
}

function categoryNames(category: Category) {
  const alias = category.nameKey?.split('.')[1] as keyof typeof id.category | undefined
  return alias ? [id.category[alias] ?? category.name, en.category[alias] ?? category.name] : [category.name]
}

export async function planFamfinaImport(rows: ImportRow[], data: {
  wallets: Wallet[]
  categories: Category[]
  items: Transaction[]
}) {
  const plan: LedgerImport = { wallets: [], categories: [], transactions: [] }
  const currentIds = new Set(data.items.map(item => item.id))
  const occurrences = new Map<string, number>()
  let skipped = 0
  const now = new Date().toISOString()
  const defaults = { archived: false, createdAt: now, color: '#2563eb' }

  function walletFor(name: string) {
    const matches = [...data.wallets, ...plan.wallets].filter(item => !item.archived && key(item.name) === key(name))
    if (matches.length > 1) throw new ImportError('ambiguousWallet', { name })
    if (matches.length) return matches[0].id
    const wallet: Wallet = { ...defaults, id: crypto.randomUUID(), name, type: 'other', initialBalance: 0, icon: 'wallet' }
    plan.wallets.push(wallet)
    return wallet.id
  }

  function categoryFor(name: string, type: Category['type']) {
    const matches = [...data.categories, ...plan.categories].filter(item =>
      !item.archived && item.type === type && categoryNames(item).some(alias => key(alias) === key(name)))
    if (matches.length > 1) throw new ImportError('ambiguousCategory', { name })
    if (matches.length) return matches[0].id
    const category: Category = { ...defaults, id: crypto.randomUUID(), name, type, icon: 'tag' }
    plan.categories.push(category)
    return category.id
  }

  for (const { date, time, type, from, to, amount, category, note, correction } of rows) {
    const signature = JSON.stringify([date, time, type, key(from), key(to), amount, key(category), note, correction])
    const occurrence = (occurrences.get(signature) ?? 0) + 1
    occurrences.set(signature, occurrence)
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([signature, occurrence])))
    const transactionId = 'famfina-' + Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
    if (currentIds.has(transactionId)) {
      skipped++
      continue
    }
    plan.transactions.push({
      id: transactionId, date, type, amount, note, walletId: walletFor(from),
      ...(type === 'transfer' ? { toWalletId: walletFor(to) } : { categoryId: categoryFor(category, type) }),
      createdAt: `${date}T${time}.000Z`, updatedAt: now,
    })
  }
  if (plan.transactions.length + plan.wallets.length + plan.categories.length + 1 > maxWrites) {
    throw new ImportError('tooMany')
  }
  const wallets = [...data.wallets, ...plan.wallets]
  const invalid = checkBalances(wallets, data.items, { put: plan.transactions, remove: [] })
  const balanceError = invalid ? { wallet: wallets.find(wallet => wallet.id === invalid.walletId)?.name ?? '', date: invalid.date } : null
  return { ...plan, skipped, balanceError }
}
