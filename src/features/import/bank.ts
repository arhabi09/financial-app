import type { Transaction } from '@/data/types'
import { suggestCategory } from '@/features/transactions/natural'
import { checkBalances, transactionChange } from '@/features/transactions/ledger'
import type { TransactionData } from '@/features/transactions/useTransactionData'
import { walletBalances } from '@/features/manage/walletBalance'

const patterns = {
  date: /^(tanggal( transaksi)?|tgl|transaction date|date|posting date)$/,
  amount: /^(nominal|amount|jumlah|mutasi|nilai)$/,
  debit: /^(debet|debit|db|keluar|withdrawal)$/,
  credit: /^(kredit|credit|cr|masuk|deposit)$/,
  note: /^(deskripsi|keterangan|uraian|description|remark[s]?|berita|detail transaksi)$/,
  ref: /^(referensi|no[.]? ref(erensi)?|ref(erence)?|transaction id)$/,
  time: /^(jam|waktu|time)$/,
  balance: /^(saldo( akhir)?|balance|running balance)$/,
}
export type Column = keyof typeof patterns
export const fields = Object.keys(patterns) as Column[]
export type Mapping = Record<Column, number>
export type Sheet = unknown[][]
const string = (cell: unknown) => String(cell ?? '').trim()
export function mapColumns(row: unknown[]) {
  return Object.fromEntries(
    fields.map((key) => [key, row.findIndex((c) => patterns[key].test(string(c).toLowerCase()))]),
  ) as Mapping
}
export function detectHeader(sheet: Sheet) {
  return Math.max(
    0,
    sheet.findIndex((row) => {
      const m = mapColumns(row)
      return m.date >= 0 && (m.amount >= 0 || (m.debit >= 0 && m.credit >= 0))
    }),
  )
}
export async function readBankFile(file: File) {
  const bytes = await file.arrayBuffer()
  const hash = await digest(bytes)
  if (/\.csv$/i.test(file.name)) {
    const Papa = await import('papaparse')
    const csv = new TextDecoder().decode(bytes)
    // Prefer a recognized header over commas in descriptions and decimal amounts.
    const delimiters = [',', ';', '\t']
    const delimiter = delimiters.sort((a, b) => score(b) - score(a))[0]
    function score(separator: string) {
      const preview = Papa.parse<string[]>(csv, { delimiter: separator, preview: 100 }).data
      const columns = mapColumns(preview[detectHeader(preview)] ?? [])
      if (columns.date >= 0 && (columns.amount >= 0 || (columns.credit >= 0 && columns.debit >= 0)))
        return Infinity
      return Math.max(0, ...preview.map((r) => r.length))
    }
    const { data, errors } = Papa.parse<string[]>(csv, { delimiter })
    if (errors.length) throw Error('format')
    return { hash, names: ['CSV'], read: async (_name: string): Promise<Sheet> => data }
  }
  const { default: read, readSheetNames } = await import('read-excel-file/browser')
  return {
    hash,
    names: await readSheetNames(bytes),
    read: (sheet: string): Promise<Sheet> => read(bytes, { sheet }),
  }
}

export async function digest(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}
function hashKey(parts: unknown[]) {
  return digest(new TextEncoder().encode(JSON.stringify(parts)).buffer)
}

function parseDate(cell: unknown, mdy: boolean) {
  if (cell instanceof Date) return cell.toISOString().slice(0, 10)
  const parts = /^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})(?:[ T]\d\d?:\d\d(?::\d\d)?)?$/.exec(string(cell))
  if (!parts) return ''
  const [, a, b, c] = parts
  const [y, m, d] = a.length === 4 ? [a, b, c] : mdy ? [c, a, b] : [c, b, a]
  const iso = [y, m.padStart(2, '0'), d.padStart(2, '0')].join('-')
  return y.length === 4 &&
    y !== '0000' &&
    Number.isFinite(Date.parse(iso)) &&
    new Date(iso).toISOString().startsWith(iso)
    ? iso
    : ''
}

function parseAmount(cell: unknown, english: boolean) {
  if (typeof cell === 'number') return Number.isSafeInteger(cell) ? cell : NaN
  let raw = string(cell)
    .replace(/^(rp|idr)\s*/i, '')
    .replace(/^\((.+)\)$/, '-$1')
  const direction = raw.match(/\s*(DB|CR)$/i)?.[1]?.toUpperCase()
  if (direction) raw = raw.replace(/\s*(DB|CR)$/i, '')
  if (english) raw = raw.replace(/[.,]/g, (s) => (s === '.' ? ',' : '.'))
  if (!/^[+-]?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,0+)?$/.test(raw)) return NaN
  const n = Number(raw.split(',')[0].replaceAll('.', ''))
  if (direction && n < 0) return NaN
  return Number.isSafeInteger(n) ? (direction === 'DB' ? -n : n) : NaN
}

export async function bankRows(
  sheet: Sheet,
  header: number,
  m: Mapping,
  wallet: string,
  file: string,
  tab: string,
  mdy: boolean,
  english: boolean,
) {
  const rows = sheet
    .slice(header + 1)
    .map((cells, i) => ({ cells, line: i + header + 2 }))
    .filter(
      ({ cells }) =>
        cells.some((c) => string(c)) &&
        !cells.some((c) =>
          /^(?:saldo awal|saldo akhir|opening balance|closing balance|subtotal|total)(?:\s*:)?$/i.test(string(c)),
        ),
    )
  const refs = new Map<string, number>()
  for (const { cells } of rows) {
    const ref = string(cells[m.ref])
    if (ref) refs.set(ref, (refs.get(ref) ?? 0) + 1)
  }
  return Promise.all(
    rows.map(async ({ cells, line }) => {
      const read = (k: Column) => parseAmount(cells[m[k]], english)
      const side = (k: Column) => (['', '-'].includes(string(cells[m[k]])) ? 0 : read(k))
      const debit = side('debit'),
        credit = side('credit')
      const value =
        m.amount >= 0 ? read('amount') : debit < 0 || credit < 0 || (debit && credit) ? NaN : credit - debit
      const note = string(cells[m.note])
        .replace(/\d(?:[ -]?\d){7,}/g, '••••')
        .slice(0, 500)
      const ref = string(cells[m.ref])
      const rowKey = await hashKey([wallet, file, tab, line])
      const refKey =
        ref && refs.get(ref) === 1 && !/^(?:0+|-|n\/a)$/i.test(ref) ? await hashKey([wallet, ref]) : ''
      const time = cells[m.time]
      const feeText = note.match(/\b(?:biaya\s+)?admin\s*(?:rp\.?\s*)?([\d.,]+)/i)?.[1]
      const fee = parseAmount(feeText, english)
      return {
        line,
        id: 'bank-' + rowKey + '-' + refKey,
        refKey,
        rowKey,
        value,
        note,
        date: parseDate(cells[m.date], mdy),
        time:
          time instanceof Date
            ? time.toISOString().slice(11, 19)
            : (string(time).match(/^\d\d?:\d\d(?::\d\d)?$/)?.[0] ?? ''),
        suggestedFee: value < 0 && fee > 0 && fee < Math.abs(value) ? String(fee) : '',
        balance: read('balance'),
      }
    }),
  )
}
export type BankRow = Awaited<ReturnType<typeof bankRows>>[number]
export type Decision = { date?: string; action?: string; category?: string; other?: string; fee?: string }
export type Decisions = Record<number, Decision>

export function bankPlan(rows: BankRow[], wallet: string, data: TransactionData, choices: Decisions) {
  const transactions: Transaction[] = []
  const used = new Set<string>()
  const wallets = data.wallets.filter((w) => !w.archived)
  const source = wallets.find((w) => w.id === wallet)
  let blocked = !source
  let incoming = 0n,
    outgoing = 0n
  const now = new Date().toISOString()
  // Include a debit's linked fee when matching a bank that combines both charges.
  const fees = new Map(data.items.filter((x) => x.linkedTransferId).map((x) => [x.linkedTransferId, x.amount]))
  const byDay = new Map<string, Transaction[]>()
  for (const x of data.items) {
    if (x.balanceAdjustment) continue
    const group = byDay.get(x.date) ?? []
    group.push(x)
    byDay.set(x.date, group)
  }
  const imported = new Map<string, Transaction>()
  for (const x of data.items)
    if (x.id.startsWith('bank-')) {
      const [, key, ref] = x.id.split('-')
      imported.set(key, x)
      if (ref) imported.set(ref, x)
    }
  const review = rows.map((row) => {
    const edit = choices[row.line] ?? {}
    const date = edit.date ?? row.date
    const type = row.value > 0 ? 'income' : 'expense'
    const amount = Math.abs(row.value)
    const existing = imported.get(row.rowKey) ?? imported.get(row.refKey)
    const same = (byDay.get(date) ?? []).filter(
      (x) =>
        x.amount === amount ||
        (type === 'expense' &&
          x.walletId === wallet &&
          x.type === 'transfer' &&
          x.amount + (fees.get(x.id) ?? 0) === amount),
    )
    const candidates = same
      .filter((x) =>
        type === 'income'
          ? x.toWalletId === wallet || (x.walletId === wallet && x.type === 'income')
          : x.walletId === wallet && x.type !== 'income',
      )
      .sort(
        (a, b) =>
          Number(b.note.toLowerCase() === row.note.toLowerCase()) -
          Number(a.note.toLowerCase() === row.note.toLowerCase()),
      )
    const opposite = same.filter(
      (x) =>
        x.walletId !== wallet &&
        x.type === (type === 'income' ? 'expense' : 'income') &&
        !x.linkedTransferId &&
        !x.recurringId,
    )
    const transfer = opposite.length > 0 || /\b(transfer|top ?up|pemindahbukuan|tf)\b/i.test(row.note)
    const status = existing
      ? 'duplicate'
      : !amount || !date
        ? 'invalid'
        : candidates.length
          ? 'similar'
          : transfer
            ? 'transfer'
            : 'new'
    const action = existing ? 'duplicate' : (edit.action ?? (status === 'new' ? 'add' : ''))
    const category = edit.category ?? suggestCategory(row.note, type, data.categories) ?? ''
    const other = edit.other ?? ''
    const feeText = edit.fee ?? row.suggestedFee
    const fee = /^\d*$/.test(feeText) ? Number(feeText || 0) : NaN
    let valid = true
    if (action === 'add' || action === 'transfer') {
      valid =
        Boolean(
          amount &&
            /^\d{4}-\d{2}-\d{2}$/.test(date) &&
            Number.isFinite(Date.parse(date)) &&
            new Date(date).toISOString().startsWith(date),
        ) &&
        (action === 'add'
          ? data.categories.some((c) => !c.archived && c.type === type && c.id === category)
          : other !== wallet &&
            wallets.some((w) => w.id === other) &&
            Number.isSafeInteger(fee) &&
            fee >= 0 &&
            fee < amount)
      if (valid) {
        const entry: Transaction = {
          id: row.id,
          date,
          note: row.note,
          createdAt: now,
          updatedAt: now,
          amount,
          walletId: wallet,
          type,
          categoryId: category,
        }
        if (action === 'transfer') {
          entry.type = 'transfer'
          delete entry.categoryId
          if (type === 'expense') {
            entry.toWalletId = other
            entry.amount -= fee
          } else {
            entry.walletId = other
            entry.toWalletId = wallet
          }
        }
        transactions.push(...transactionChange(entry, action === 'transfer' ? fee : 0, []).put)
        if (type === 'income') incoming += BigInt(amount)
        else outgoing += BigInt(amount)
      }
    } else if (action.startsWith('pair:')) {
      // Explicitly reclassify the other side in place, preserving its identity and note.
      const prior = opposite.find((x) => x.id === action.slice(5))
      if (!prior || used.has(prior.id) || !wallets.some((w) => w.id === prior.walletId)) valid = false
      else {
        used.add(prior.id)
        const transfer: Transaction = {
          ...prior,
          type: 'transfer',
          updatedAt: now,
          walletId: type === 'income' ? prior.walletId : wallet,
          toWalletId: type === 'income' ? wallet : prior.walletId,
        }
        delete transfer.categoryId
        transactions.push(transfer)
        if (type === 'income') incoming += BigInt(amount)
        else outgoing += BigInt(amount)
      }
    } else if (action.startsWith('match:')) {
      const id = action.slice(6)
      valid = !used.has(id) && candidates.some((x) => x.id === id)
      used.add(id)
    } else valid = action === 'skip' || action === 'duplicate'
    if (!valid) blocked = true
    return { ...row, date, action, category, other, type, candidates, opposite, status, valid, existing }
  })
  const changed = new Set(transactions.map((x) => x.id))
  const all = [...data.items.filter((x) => !changed.has(x.id)), ...transactions]
  const issue = checkBalances(data.wallets, data.items, { put: transactions, remove: [] })
  const shortage =
    issue &&
    -(
      BigInt(data.wallets.find((w) => w.id === issue.walletId)?.initialBalance ?? 0) +
      (walletBalances(all, issue.date).get(issue.walletId) ?? 0n)
    )
  const dated = review.filter((r) => r.date)
  const end = dated
    .map((r) => r.date)
    .sort()
    .at(-1)
  const latest = dated.filter((r) => r.date === end)
  const timed =
    latest.every((x) => x.time) && latest.length
      ? [...latest].sort((a, b) => a.time.padStart(8, '0').localeCompare(b.time.padStart(8, '0'))).at(-1)
      : undefined
  const last =
    timed ?? (dated[0]?.date !== end ? latest.at(-1) : dated.at(-1)?.date !== end ? latest[0] : latest.at(-1))
  const difference =
    last && Number.isFinite(last.balance)
      ? BigInt(last.balance) -
        BigInt(source?.initialBalance ?? 0) -
        (walletBalances(all, last.date).get(wallet) ?? 0n)
      : undefined
  return { transactions, review, blocked, incoming, outgoing, issue, shortage, difference, end }
}
