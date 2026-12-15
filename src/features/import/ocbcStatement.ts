export type PdfProblem =
  | 'locked'
  | 'wrong'
  | 'unreadable'
  | 'scan'
  | 'unsupported'
  | 'currency'
  | 'incomplete'
  | 'fraction'
  | 'limit'
  | 'empty'
export class StatementError extends Error {
  readonly reason: PdfProblem
  constructor(reason: PdfProblem) {
    super(reason)
    this.reason = reason
  }
}

export type Fragment = { text: string; x: number; y: number }
type Line = { text: string; x: number }
type Entry = { date: string; note: string; debit: number; credit: number; balance: number }
export type Statement = { suffix: string; opening: number; entries: Entry[] }

// PDF content streams may draw one column at a time. Reassemble by baseline, then left to right.
function lines(fragments: Fragment[]): Line[] {
  const groups: Fragment[][] = []
  for (const part of [...fragments].sort((a, b) => b.y - a.y)) {
    const previous = groups.at(-1)
    if (previous && Math.abs(previous[0].y - part.y) <= 2) previous.push(part)
    else groups.push([part])
  }
  return groups.map((group) => {
    group.sort((a, b) => a.x - b.x)
    return {
      x: group[0].x,
      text: group
        .map((part) => part.text)
        .join(' ')
        .normalize('NFKC')
        .replace(/\s+/g, ' ')
        .trim(),
    }
  })
}

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const aliases: Record<string, string> = { mei: 'may', agu: 'aug', ags: 'aug', okt: 'oct', des: 'dec' }
const datePattern = /^(\d{1,2})[-/ ]([a-z]{3,9}|\d\d?)[-/ ](\d{4})(?:\s+|$)/i
function dateFrom(match: RegExpMatchArray) {
  const key = match[2].toLowerCase().slice(0, 3)
  const month = Number(key) || months.indexOf(aliases[key] ?? key) + 1
  const iso = [match[3], String(month).padStart(2, '0'), match[1].padStart(2, '0')].join('-')
  if (!Number.isFinite(Date.parse(iso)) || !new Date(iso).toISOString().startsWith(iso))
    throw new StatementError('incomplete')
  return iso
}

function money(token: string) {
  if (token === '-' || token === '–') return 0
  // The statement may use 10,000.00 or 10.000,00. Never round fractions into whole Rupiah.
  const match =
    /^(-?(?:\d{1,3}(?:,\d{3})+|\d+))(?:\.(\d\d))?$/.exec(token) ??
    /^(-?(?:\d{1,3}(?:\.\d{3})+|\d+))(?:,(\d\d))?$/.exec(token)
  if (!match) throw new StatementError('incomplete')
  if (match[2] && match[2] !== '00') throw new StatementError('fraction')
  const amount = Number(match[1].replace(/[.,]/g, ''))
  if (!Number.isSafeInteger(amount)) throw new StatementError('incomplete')
  return amount
}

function description(text: string) {
  return text
    .replace(/\d(?:[ .-]?\d){7,}/g, '••••')
    .trim()
    .slice(0, 500)
}

function readEntry(line: string, date: RegExpMatchArray, previous: number): Entry {
  const parts = line.slice(date[0].length).replace(datePattern, '').trim().split(' ')
  const balance = money(parts.pop() ?? '')
  const amount = money(parts.pop() ?? '')
  const delta = BigInt(balance) - BigInt(previous)
  // A blank debit/credit cell may not produce a text fragment. Require the balance to prove its direction.
  const pair = /^(?:[-–]|[\d.,]+)$/.test(parts.at(-1) ?? '')
  const debit = pair ? money(parts.pop()!) : delta < 0n ? amount : 0
  const credit = pair || delta > 0n ? amount : 0
  if (debit < 0 || credit < 0 || Boolean(debit) === Boolean(credit) || BigInt(credit) - BigInt(debit) !== delta)
    throw new StatementError('incomplete')
  return { date: dateFrom(date), note: description(parts.join(' ')), debit, credit, balance }
}

export function parseOcbc(pages: Fragment[][]): Statement[] {
  if (!pages.some((p) => p.length)) throw new StatementError('scan')
  const all = pages.map(lines)
  const text = all
    .flat()
    .map((x) => x.text)
    .join('\n')
  if (
    !/OCBC/i.test(text) ||
    !/(?:Tgl Trans|Trans Date|Tanggal Transaksi|Transaction Date)/i.test(text) ||
    !/(?:debet|debit)[^\n]*(?:kredit|credit)[^\n]*(?:saldo|balance)/i.test(text)
  )
    throw new StatementError('unsupported')
  const result: Statement[] = []
  let active: Statement | undefined
  let account = '',
    currency = '',
    rowX = 0
  let sawOther = false
  for (const page of all) {
    let continuation = false
    for (const { text: line, x } of page) {
      const number = line.match(/(?:no\.? rekening|account (?:number|no\.?))\s*:?\s*([\dX*]{6,})/i)?.[1]
      if (number) {
        if (active && account && number !== account) throw new StatementError('incomplete')
        if (account !== number) currency = ''
        account = number
        continuation = false
        continue
      }
      const code = line.match(/(?:mata uang|currency)\s*:?\s*([A-Z]{3})\b/i)?.[1]?.toUpperCase()
      if (code) {
        if (active && code !== 'IDR') throw new StatementError('incomplete')
        currency = code
        continuation = false
        continue
      }
      if (/^(?:saldo awal|opening balance|beginning balance)\b/i.test(line)) {
        if (active) throw new StatementError('incomplete')
        if (currency !== 'IDR') {
          sawOther = true
          continue
        }
        active = { opening: money(line.split(' ').at(-1)!), suffix: account.slice(-4), entries: [] }
        continuation = false
        continue
      }
      if (!active) continue
      const previous = active.entries.at(-1)
      const balance = previous?.balance ?? active.opening
      if (/^(?:saldo akhir|closing balance|ending balance)\b/i.test(line)) {
        if (money(line.split(' ').at(-1)!) !== balance) throw new StatementError('incomplete')
        if (active.entries.length) result.push(active)
        active = undefined
        continuation = false
        continue
      }
      const date = line.match(datePattern)
      if (date) {
        active.entries.push(readEntry(line, date, balance))
        rowX = x
        continuation = true
        continue
      }
      if (
        /^(?:tgl trans|trans date|halaman|page|total|sub ?total|saldo pindahan|bersambung|continued|tanggal pelaporan|reporting date|PT Bank|www\.|OCBC)/i.test(
          line,
        )
      ) {
        continuation = false
        continue
      }
      // A malformed row must not disappear even if later transactions cancel out its effect.
      if (/^[0-9]{1,2}[-/]\S+/.test(line) || /[\d.,]+\s+[\d.,]+\s+[\d.,]+$/.test(line))
        throw new StatementError('incomplete')
      if (previous && continuation && x > rowX + 10) previous.note = description(previous.note + ' ' + line)
    }
  }
  if (active) throw new StatementError('incomplete')
  if (!result.length) throw new StatementError(sawOther ? 'currency' : 'empty')
  return result
}
