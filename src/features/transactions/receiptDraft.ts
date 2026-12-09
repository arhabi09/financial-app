import type { Category } from '@/data/types'

export type ReceiptPayment =
  | 'cash' | 'gopay' | 'ovo' | 'dana' | 'shopeepay' | 'linkaja' | 'qris'
  | 'bca' | 'mandiri' | 'bri' | 'bni' | 'debit' | 'credit'

export interface ReceiptDraft {
  amount?: number
  /** Likely totals, best guess first, when the receipt does not agree with itself. */
  amountCandidates?: number[]
  date?: string
  merchant?: string
  /** Names of the goods or dishes listed on the receipt, in printed order. */
  items?: string[]
  categoryId?: string
  /** How the receipt says it was paid. */
  payment?: ReceiptPayment
  needsTransactionType?: true
  unconfirmedPayment?: true
  fee?: number
}

type HintKey = 'food' | 'transport' | 'shopping' | 'bills' | 'entertainment' | 'health' | 'education'

const transferLabels = [
  /^(?:nominal transfer|jumlah (?:transfer|yang ditransfer)|transfer amount)(?![a-z])/i,
  /^(?:nominal|jumlah|amount)(?![a-z])/i,
]
const totalLabels = [
  /^(?:total debit|total didebit|total dibebankan|total amount debited)(?![a-z])/i,
  /^(?:grand total|amount due|total due|total (?:yang (?:harus )?|harus )?dibayar|total (?:pembayaran|bayar|akhir|tagihan|pesanan))(?![a-z])/i,
  /^(?:nominal (?:pembayaran|transaksi)|jumlah pembayaran|payment amount|amount paid)(?![a-z])/i,
  /^(?:total(?: (?:belanja|pembelian|transaksi|harga|netto))?|jumlah (?:bayar|tagihan))(?![a-z])/i,
]
// Alfamart prints the item count between the label and the total: "Total Item 2 18,900".
const itemCountTotal = /^total (?:items?|item\(s\)|qty)\s*[:=]?\s*\d{1,3}(?=\s+\S)/i

// Bank-specific tenders come before the generic debit and credit labels.
const tenders: [ReceiptPayment, RegExp][] = [
  ['gopay', /^(?:g[o0][- ]*pay|g[o0][- ]*m[o0c][b8]ile)(?![a-z])/i],
  ['ovo', /^ovo(?![a-z])/i],
  ['dana', /^dana(?![a-z])/i],
  ['shopeepay', /^shopee ?pay(?![a-z])/i],
  ['linkaja', /^link ?aja(?![a-z])/i],
  ['qris', /^qris(?![a-z])/i],
  ['bca', /^(?:(?:bayar |kartu )?(?:debit|kredit|credit|edc|flazz)\s+)?bca(?![a-z])/i],
  ['mandiri', /^(?:(?:bayar |kartu )?(?:debit|kredit|credit|edc|e-?money)\s+)?mandiri(?![a-z])/i],
  ['bri', /^(?:(?:bayar |kartu )?(?:debit|kredit|credit|edc)\s+)?(?:bri|brizzi)(?![a-z])/i],
  ['bni', /^(?:(?:bayar |kartu )?(?:debit|kredit|credit|edc|tapcash)\s+)?bni(?![a-z])/i],
  ['debit', /^(?:bayar )?(?:kartu )?(?:debit|edc)(?![a-z])/i],
  ['credit', /^(?:bayar )?(?:kartu )?(?:kredit|credit(?: card)?)(?![a-z])/i],
  ['cash', /^(?:bayar )?(?:uang )?(?:tunai|cash)(?![a-z])/i],
]
const paymentWords: [ReceiptPayment, RegExp][] = [
  ['gopay', /\b(?:g[o0][- ]*pay|g[o0][- ]*m[o0c][b8]ile)\b/], ['ovo', /\bovo\b/], ['dana', /\bdana\b/],
  ['shopeepay', /\bshopee ?pay\b/], ['linkaja', /\blink ?aja\b/], ['qris', /\bqris\b/],
  ['bca', /\bbca\b/], ['mandiri', /\bmandiri\b/], ['bri', /\b(?:bri|brizzi)\b/], ['bni', /\bbni\b/],
  ['debit', /\bdebit\b/], ['credit', /\b(?:kredit|credit)\b/], ['cash', /\b(?:tunai|cash)\b/],
]
const paymentMethodLabel = /^(?:metode (?:pembayaran|bayar)|dibayar (?:pakai|dengan|via|menggunakan)|bayar (?:pakai|via|dengan)|payment method|paid (?:with|by))\b\s*[:=]?\s*/i
const changeLabel = /^(?:kembali(?:an)?|uang kembali(?:an)?|change(?: due)?)(?![a-z])/i

const brands: { name: string; pattern: RegExp; hint: HintKey; platform?: true }[] = [
  { name: 'MR.DIY', pattern: /\bmr ?d ?i ?[yv]\b/, hint: 'shopping' },
  { name: 'Indomaret', pattern: /\bindomaret\b/, hint: 'shopping' },
  { name: 'Alfamart', pattern: /\balfamart\b/, hint: 'shopping' },
  { name: 'Alfamidi', pattern: /\balfamidi\b/, hint: 'shopping' },
  { name: 'Lawson', pattern: /\blawson\b/, hint: 'shopping' },
  { name: 'FamilyMart', pattern: /\bfamily ?mart\b/, hint: 'shopping' },
  { name: 'Circle K', pattern: /\bcircle ?k\b/, hint: 'shopping' },
  { name: 'Super Indo', pattern: /\bsuper ?indo\b/, hint: 'shopping' },
  { name: 'Hypermart', pattern: /\bhypermart\b/, hint: 'shopping' },
  { name: 'Transmart', pattern: /\btransmart\b/, hint: 'shopping' },
  { name: 'Lotte Mart', pattern: /\blotte ?mart\b/, hint: 'shopping' },
  { name: 'Ranch Market', pattern: /\branch market\b/, hint: 'shopping' },
  { name: 'Ace Hardware', pattern: /\bace hardware\b/, hint: 'shopping' },
  { name: 'Informa', pattern: /\binforma\b/, hint: 'shopping' },
  { name: 'IKEA', pattern: /\bikea\b/, hint: 'shopping' },
  { name: 'Miniso', pattern: /\bminiso\b/, hint: 'shopping' },
  { name: 'Daiso', pattern: /\bdaiso\b/, hint: 'shopping' },
  { name: 'Gramedia', pattern: /\bgramedia\b/, hint: 'shopping' },
  { name: 'Uniqlo', pattern: /\buniqlo\b/, hint: 'shopping' },
  { name: 'Tokopedia', pattern: /\btokopedia\b/, hint: 'shopping' },
  { name: 'Shopee', pattern: /\bshopee\b(?! ?(?:pay|food))/, hint: 'shopping' },
  { name: 'Lazada', pattern: /\blazada\b/, hint: 'shopping' },
  { name: 'Blibli', pattern: /\bblibli\b/, hint: 'shopping' },
  { name: 'Starbucks', pattern: /\bstarbucks\b/, hint: 'food' },
  { name: 'KFC', pattern: /\bkfc\b/, hint: 'food' },
  { name: "McDonald's", pattern: /\bmc ?donald ?s?\b/, hint: 'food' },
  { name: 'Burger King', pattern: /\bburger king\b/, hint: 'food' },
  { name: 'Pizza Hut', pattern: /\bpizza hut\b/, hint: 'food' },
  { name: "Domino's", pattern: /\bdomino ?s pizza\b/, hint: 'food' },
  { name: 'HokBen', pattern: /\bhok ?ben\b|\bhoka hoka bento\b/, hint: 'food' },
  { name: 'Richeese Factory', pattern: /\bricheese\b/, hint: 'food' },
  { name: 'Mie Gacoan', pattern: /\bgacoan\b/, hint: 'food' },
  { name: 'Kopi Kenangan', pattern: /\bkopi kenangan\b/, hint: 'food' },
  { name: 'Janji Jiwa', pattern: /\bjanji jiwa\b/, hint: 'food' },
  { name: 'Fore Coffee', pattern: /\bfore coffee\b/, hint: 'food' },
  { name: 'Point Coffee', pattern: /\bpoint coffee\b/, hint: 'food' },
  { name: 'Tomoro Coffee', pattern: /\btomoro\b/, hint: 'food' },
  { name: 'Chatime', pattern: /\bchatime\b/, hint: 'food' },
  { name: 'Mixue', pattern: /\bmixue\b/, hint: 'food' },
  { name: 'J.CO', pattern: /\bj ?co (?:donuts?|coffee)\b/, hint: 'food' },
  { name: 'Yoshinoya', pattern: /\byoshinoya\b/, hint: 'food' },
  { name: 'Marugame Udon', pattern: /\bmarugame\b/, hint: 'food' },
  // Narrow thermal printing distorts this brand, so accept its usual OCR variants.
  { name: 'Toko Kopi Tuku', pattern: /\b(?:toko|toxo) kopi tu[km]u\b|\btetangga tu[km]u\b/, hint: 'food' },
  { name: 'GoFood', pattern: /\bgo ?food\b/, hint: 'food', platform: true },
  { name: 'GrabFood', pattern: /\bgrab ?food\b/, hint: 'food', platform: true },
  { name: 'GoRide', pattern: /\bgo ?ride\b/, hint: 'transport' },
  { name: 'GoCar', pattern: /\bgo ?car\b/, hint: 'transport' },
  { name: 'GrabBike', pattern: /\bgrab ?bike\b/, hint: 'transport' },
  { name: 'GrabCar', pattern: /\bgrab ?car\b/, hint: 'transport' },
  { name: 'TikTok Shop', pattern: /\btik ?tok\b/, hint: 'shopping', platform: true },
  { name: 'ShopeeFood', pattern: /\bshopee ?food\b/, hint: 'food', platform: true },
  { name: 'Pertamina', pattern: /\bpertamina\b/, hint: 'transport' },
  { name: 'Shell', pattern: /\bshell\b/, hint: 'transport' },
  { name: 'Secure Parking', pattern: /\bsecure parking\b/, hint: 'transport' },
  { name: 'KAI', pattern: /\bkai access\b|\bkereta api indonesia\b/, hint: 'transport' },
  { name: 'Guardian', pattern: /\bguardian\b/, hint: 'health' },
  { name: 'Watsons', pattern: /\bwatsons\b/, hint: 'health' },
  { name: 'Kimia Farma', pattern: /\bkimia farma\b/, hint: 'health' },
  { name: 'Apotek K-24', pattern: /\bapotek k ?24\b/, hint: 'health' },
  { name: 'Century', pattern: /\bcentury (?:healthcare|apotek)\b|\bapotek century\b/, hint: 'health' },
  { name: 'PLN', pattern: /\bpln\b|\blistrik prabayar\b/, hint: 'bills' },
  { name: 'IndiHome', pattern: /\bindihome\b/, hint: 'bills' },
  { name: 'Cinema XXI', pattern: /\bcinema ?xxi\b|\bxxi\b/, hint: 'entertainment' },
  { name: 'CGV', pattern: /\bcgv\b/, hint: 'entertainment' },
  { name: 'Cinepolis', pattern: /\bcinepolis\b/, hint: 'entertainment' },
]

function cleanAmount(line: string) {
  let value = line.trim().replace(/^[:=]\s*/, '').replace(/^(?:rp\.?|idr)\s*/i, '')
    .replace(/\s*(?:idr|rp)$/i, '').trim().replace(/,-$/, '').replace(/(\d)\s*([.,])\s*(?=[\doOeEaQD@])/g, '$1$2')
  // OCR reads a thermal printer's slashed zero as a letter, as in "128.00e" or "39.00a".
  if (/^\d[\d.,oOeEaQD@]*$/.test(value)) value = value.replace(/[oOeEaQD@]/g, '0')
  return value
}

function readAmount(line: string) {
  // Small raised cents can merge into the last group: "Rp758.760,00" read as "758.760000".
  const value = cleanAmount(line).replace(/^(\d{1,3}(?:[.,]\d{3})+?)0{1,3}$/, '$1')
  // A last group shorter than three digits is cents even when OCR turned ",00" into ".00".
  if (!/^(?:\d+(?:[.,]0{1,2})?|\d{1,3}(?:\.\d{3})+(?:[.,]0{1,2})?|\d{1,3}(?:,\d{3})+(?:[.,]0{1,2})?|\d{1,3}(?: \d{3})+(?:[.,]0{1,2})?)$/.test(value)) return
  const whole = value.replace(/[.,]0{1,2}$/, '').replace(/[., ]/g, '')
  const amount = Number(whole)
  if (Number.isSafeInteger(amount) && amount > 0) return amount
}

// Words that may sit between a label and its amount, such as "Total Incl. PPN" or "GO-MOBILE (E-WALLET)".
const qualifier = /^(?:\.(?=\s|$)|[:=]|\([^()\d]{1,24}\)|incl(?:uding|\.)?\s*(?:ppn|pajak|tax|pb1)|(?:sudah )?termasuk (?:ppn|pajak))\s*/i

function stripQualifiers(tail: string) {
  let value = tail.trim()
  for (let previous = ''; previous !== value;) {
    previous = value
    value = value.replace(qualifier, '').trim()
  }
  return value
}

/** Amount after a label on the same row, or on the next row when the label stands alone. */
function amountAfter(lines: string[], index: number, label: RegExp, nextLine = true, read = readAmount) {
  const match = label.exec(lines[index])
  if (!match) return
  const tail = stripQualifiers(lines[index].slice(match[0].length))
  if (/^(?:rp\.?|idr)?$/i.test(tail)) return nextLine ? read(lines[index + 1] ?? '') : undefined
  return read(tail)
}

/** Distinct amounts from the highest-priority label tier that has any. */
function labeledAmounts(lines: string[], labels: RegExp[]): number[] {
  for (const label of labels) {
    const amounts: number[] = []
    for (let i = 0; i < lines.length; i++) {
      const amount = amountAfter(lines, i, label, label !== itemCountTotal)
      if (amount !== undefined && !amounts.includes(amount)) amounts.push(amount)
    }
    if (amounts.length) return amounts
  }
  return []
}

/** Like readAmount, but also accepts a final thousands group that lost a digit, as in "120.90". */
function readLooseAmount(line: string) {
  const amount = readAmount(line)
  if (amount !== undefined) return amount
  const value = cleanAmount(line)
  if (/^\d{1,3}(?:([.,])\d{3})*[.,]\d{2}$/.test(value) && !/[.,]0{1,2}$/.test(value)) return readAmount(value + '0')
}

function standaloneAmounts(lines: string[]) {
  const amounts: number[] = []
  for (const [index, line] of lines.entries()) {
    if (!/^(?:rp\.?|idr)\s*\d/i.test(line)) continue
    if (/\b(?:biaya|fee|saldo|balance|cashback|diskon|promo|kembal\w*)\b/i.test(lines[index - 1] ?? '')) continue
    const amount = readAmount(line)
    if (amount !== undefined && !amounts.includes(amount)) amounts.push(amount)
  }
  return amounts
}

type Tender = { payment?: ReceiptPayment; paid?: number; reliable?: boolean; partial?: boolean }

/** The payment method and the amount it actually paid, net of any change. */
function receiptTender(lines: string[]): Tender {
  let payment: ReceiptPayment | undefined
  let tendered: number | undefined
  let partial = false
  let cash = false
  let change: number | undefined
  for (let i = 0; i < lines.length; i++) {
    const tender = tenders.find(([, pattern]) => pattern.test(lines[i]))
    if (tender) {
      const exact = amountAfter(lines, i, tender[1])
      const amount = exact ?? amountAfter(lines, i, tender[1], true, readLooseAmount)
      payment ??= tender[0]
      if (amount !== undefined && tendered === undefined) {
        tendered = amount
        partial = exact === undefined
        cash = tender[0] === 'cash'
      }
      continue
    }
    const changeMatch = changeLabel.exec(lines[i])
    if (changeMatch && change === undefined) {
      const tail = stripQualifiers(lines[i].slice(changeMatch[0].length))
      change = /^(?:rp\.?\s*)?0+(?:[.,]0+)?$/i.test(tail) ? 0 : readAmount(tail)
    }
  }
  if (!payment) {
    for (const line of lines) {
      const label = paymentMethodLabel.exec(line)
      if (!label) continue
      const text = keywords(line.slice(label[0].length))
      payment = paymentWords.find(([, pattern]) => pattern.test(text))?.[0]
      if (payment) break
    }
  }
  if (tendered === undefined) return { payment }
  if (change !== undefined) {
    const paid = tendered - change
    return { payment, paid: paid > 0 ? paid : undefined, reliable: true, partial }
  }
  // Cash without a change line may have been overpaid, so it cannot contradict the total.
  return { payment, paid: tendered, reliable: !cash, partial }
}

const lookalikeZeros = '0689'

/** Thermal printers slash their zeros, which OCR often reads as 6, 8 or 9. */
function lookalike(first: number, second: number) {
  const a = String(first)
  const b = String(second)
  return a.length === b.length && a !== b &&
    [...a].every((digit, index) => digit === b[index] || (lookalikeZeros.includes(digit) && lookalikeZeros.includes(b[index])))
}

function restoreZeros(first: number, second: number) {
  const b = String(second)
  const digits = [...String(first)].map((digit, index) => digit === b[index] ? digit : '0')
  // Payable Rupiah amounts end in whole hundreds; a stray 6, 8 or 9 there is another misread zero.
  for (let index = Math.max(0, digits.length - 2); index < digits.length; index++) {
    if ('689'.includes(digits[index])) digits[index] = '0'
  }
  return Number(digits.join(''))
}

function decideAmount(totals: number[], tender: Tender): { amount?: number; candidates?: number[] } {
  const paid = tender.reliable ? tender.paid : undefined
  // A payment amount that lost a digit can expose a misread total, but is never offered itself.
  const offered = tender.partial ? [] : [paid ?? 0]
  if (totals.length === 1) {
    const [total] = totals
    if (paid === undefined || paid === total || !lookalike(total, paid)) return { amount: total }
    return { candidates: unique([restoreZeros(total, paid), total, ...offered]) }
  }
  if (totals.length > 1) {
    if (paid !== undefined && !tender.partial && totals.includes(paid)) return { amount: paid }
    return { candidates: totals }
  }
  if (paid !== undefined && !tender.partial) return { amount: paid }
  return {}
}

/** Amount printed at the end of a line, as in "PPN included in total Rp 11.892". */
function trailingAmount(line: string, read = readAmount) {
  const match = /(?:(?:rp\.?|idr)\s*)?\d(?:[\d.,oOeEaQD@]|[.,] (?=\d))*$/i.exec(line)
  return match ? read(match[0]) : undefined
}

/** Every plausible reading of an amount whose zeros OCR may have misread, or that lost a digit. */
function readings(value: number) {
  const variants = (amount: number) => {
    const digits = [...String(amount)]
    const spots = digits.flatMap((digit, index) => index > 0 && '689'.includes(digit) ? [index] : []).slice(-5)
    const found = new Set<number>()
    for (let mask = 0; mask < 1 << spots.length; mask++) {
      const copy = [...digits]
      spots.forEach((spot, bit) => { if (mask & (1 << bit)) copy[spot] = '0' })
      found.add(Number(copy.join('')))
    }
    return [...found]
  }
  return [...variants(value), ...(value < 1_000_000 ? variants(value * 10) : [])]
}

const taxName = /\b(?:ppn|pb1|pajak|tax|vat)\b/i
const includedWord = /\b(?:incl\w*|termasuk|sudah)\b/i

/** Tax that the total already includes, which rarely has zeros for OCR to misread. */
function includedTax(lines: string[]) {
  for (const [index, line] of lines.entries()) {
    if (!taxName.test(line) || !includedWord.test(line) || /^(?:sub ?)?total\b/i.test(line)) continue
    const amount = trailingAmount(line) ?? readAmount(lines[index + 1] ?? '')
    if (amount !== undefined) return amount
  }
}

/** Subtotal plus the tax and service printed under it, when the total excludes them. */
function summedTotal(lines: string[]) {
  const subtotal = labeledAmounts(lines, [/^sub ?total(?![a-z])/i])
  if (subtotal.length !== 1) return
  const extras = lines
    .filter(line => /^(?:ppn|pb1|pajak(?: resto)?|tax|vat|service(?: charge)?|svc|biaya layanan)\b/i.test(line) && !includedWord.test(line))
    .map(line => trailingAmount(line))
  if (!extras.length || extras.some(amount => amount === undefined)) return
  return subtotal[0] + extras.reduce<number>((sum, amount) => sum + amount!, 0)
}

type Reading = { value: number; weight: number }

/**
 * Checks the total against the receipt's own arithmetic. Each figure that could be the total
 * votes for its readings that agree with the included tax or with subtotal plus tax; a figure
 * read as printed counts double, and the labelled total and payment count double again.
 */
function checkedAmount(lines: string[], figures: Reading[]): { amount?: number; candidates?: number[] } | undefined {
  const tax = includedTax(lines)
  const sum = tax === undefined ? summedTotal(lines) : undefined
  if (tax === undefined && sum === undefined) return
  const agrees = (total: number) => tax !== undefined
    ? [10, 11, 12].some(rate => Math.abs(total * rate / (100 + rate) - tax) <= 1)
    : total === sum
  const votes = new Map<number, number>()
  for (const { value, weight } of figures) {
    for (const reading of new Set(readings(value))) {
      if (agrees(reading)) votes.set(reading, (votes.get(reading) ?? 0) + weight * (reading === value ? 2 : 1))
    }
  }
  // Rupiah totals end in whole hundreds, so an odd reading only wins when no round one agrees.
  const round = [...votes].filter(([value]) => value % 100 === 0)
  const ranked = (round.length ? round : [...votes]).sort((a, b) => b[1] - a[1])
  if (ranked.length === 1 || (ranked.length > 1 && ranked[0][1] > ranked[1][1])) return { amount: ranked[0][0] }
  if (ranked.length) return { candidates: ranked.map(([value]) => value) }
}

function unique(values: number[]) {
  return values.filter((value, index) => value > 0 && values.indexOf(value) === index)
}

const monthNames = [
  'jan januari january', 'feb februari february', 'mar maret march', 'apr april',
  'mei may', 'jun juni june', 'jul juli july', 'agu agt agustus aug august',
  'sep sept september', 'okt oktober oct october', 'nov november', 'des desember dec december',
]

function isoDate(year: number, month: number, day: number) {
  // A two-digit year from the future is more likely a tax or reference number.
  if (year < 100) year += year + 2000 > new Date().getFullYear() + 1 ? 1900 : 2000
  if (year < 1900 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) return
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day) return parsed.toISOString().slice(0, 10)
}

/** Reads a two-digit day or month, repairing a leading zero that OCR misread only if needed. */
function datePart(text: string, max: number) {
  text = text.replace(/[oOeEaQD@]/, '0')
  const value = Number(text)
  if (value >= 1 && value <= max) return value
  if (text.length === 2 && '689'.includes(text[0])) return Number(text[1])
  return value
}

function parseDate(line: string) {
  const numeric = /(?<![a-z\d])([\doOeEaQD@]?\d) ?[-/.] ?([\doOeEaQD@]?\d) ?[-/.] ?((?:19|20)\d{2}|\d{2})\b/i.exec(line)
  if (numeric) {
    const date = isoDate(Number(numeric[3]), datePart(numeric[2], 12), datePart(numeric[1], 31))
    if (date) return date
  }
  const named = /\b(\d{1,2})[ .-]+([a-z]{3,9})[ .,-]+((?:19|20)\d{2}|\d{2})\b/i.exec(line)
  if (named) {
    const name = named[2].toLowerCase()
    const month = monthNames.findIndex(names => names.split(' ').includes(name)) + 1
    const date = isoDate(Number(named[3]), month, datePart(named[1], 31))
    if (date) return date
  }
  const iso = /\b((?:19|20)\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(line)
  if (iso) return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  // m-BCA prints "07/12 10:22:11" without a year: the latest such day that is not in the future.
  const yearless = /^(\d{2})\/(\d{2}) \d{2}:\d{2}/.exec(line)
  if (yearless) {
    const now = new Date()
    const date = isoDate(now.getFullYear(), Number(yearless[2]), Number(yearless[1]))
    if (date && date > now.toISOString().slice(0, 10)) return isoDate(now.getFullYear() - 1, Number(yearless[2]), Number(yearless[1]))
    return date
  }
}

function receiptDate(lines: string[]) {
  const usable = lines.filter(line =>
    !/\b(?:jatuh tempo|kadaluarsa|kedaluwarsa|due date|expir\w*|valid until|berlaku)\b/i.test(line))
  const labeled = usable.filter(line => /\b(?:tanggal|tgl|date)\b/i.test(line) && !/\b(?:print|cetak)\b/i.test(line))
  // Some receipts print their timestamp near the footer, so search the rest only if the top has none.
  for (const group of labeled.length ? [labeled] : [usable.slice(0, 22), usable.slice(22)]) {
    const found = new Set(group.map(parseDate).filter(Boolean))
    if (found.size === 1) return [...found][0]
    if (found.size > 1) return
  }
}

type Brand = (typeof brands)[number]

function findBrand(lines: string[]): Brand | undefined {
  const top = keywords(lines.slice(0, 8).join(' '))
  const body = keywords(lines.join(' '))
  return brands.find(brand => !brand.platform && brand.pattern.test(top)) ??
    brands.find(brand => !brand.platform && brand.pattern.test(body)) ??
    brands.find(brand => brand.pattern.test(body))
}

/** Drops words of a bank watermark ("Danamon", "A member of MUFG") that OCR mixed into a line. */
function withoutWatermark(text: string) {
  return text.split(' ').filter(word =>
    !/^(?:\(?o\)?|\(o\w*|[a-z]?[hmn]?ufg|\w*ber(?:o[ft])?|o[ft]|a?[mn][ec][mn]b\w*|amer|aoemb|dan\w*|da|d|u|nar\w*)$/i.test(word))
    .join(' ').trim()
}

function receiptMerchant(lines: string[], brand: Brand | undefined, watermarked: boolean) {
  const label = /^(?:nama\s+(?:merchant|pedagang|toko)|merchant(?: tujuan| name)?|pedagang|(?:di)?bayar ke|toko\s*:)\s*[:=]?\s*/i
  // An order summary names the seller as "Toko <name>" below its heading; on top it is the shop's own name.
  const sellerLabel = /^toko\s+(?=\p{L}{3})/iu
  const otherField = /^(?:id|nmid|rrn|pan|status|tanggal|nominal|no\b\.?|acquirer|terminal|reff?)\b/i
  const clean = (text: string) => watermarked ? withoutWatermark(text) : text
  const usable = (name: string) => /\p{L}{3}/u.test(name) && name.length <= 64 && !/\d{4}/.test(name) && !otherField.test(name)
  for (const [index, text] of lines.entries()) {
    const line = clean(text)
    const match = label.exec(line) ?? (index >= 2 || brand?.platform ? sellerLabel.exec(line) : null)
    if (!match) continue
    const rest = clean(line.slice(match[0].length))
    if (usable(rest)) return rest
    if (otherField.test(rest)) continue
    // The value sits on its own line; a watermark can push it a few lines away from its label.
    for (const offset of [1, 2, 3, -1, -2]) {
      const name = clean(lines[index + offset] ?? '')
      if (usable(name) && !label.exec(name)) return name
    }
  }
  if (brand && !brand.platform) return brand.name
  const candidates = lines.slice(0, 6).filter(line => line.length >= 3 && line.length <= 64 && /\p{L}{3}/u.test(line) &&
    !/^(?:\d|(?:struk|nota|faktur|invoice|event|bill|print|status|qris|pembayaran|transfer|nominal|lemon[s8]?|receipt|cash receipt|bukti|terima kasih|welcome|selamat datang|tanggal|date|waktu|jam|telp|hp|npwp|j(?:l|ln)\.?|jalan|alamat|no|kasir|cashier|tax|ppn|total|sub\s*total|pesanan|order|detail|rincian|ringkasan|selesai|berhasil|sukses)\b)/i.test(line) &&
    // The app's own name heads its receipts; the restaurant or service follows.
    !/^(?:gojek|grab|tiktok|tik tok|shopee|blu|mybca|m-bca|danamon)$/i.test(line) &&
    !/(?:@|https?:|www\.|\b\d{6,}\b|\d+[.,]\d{3}\b)/i.test(line) &&
    !brands.some(entry => entry.platform && entry.pattern.test(keywords(line))))
  // A company's legal name usually follows its trading name.
  return candidates.find(line => !/^pt\.?\s/i.test(line)) ?? candidates[0]
}

const hints: { key: HintKey; strong: RegExp; aliases: RegExp }[] = [
  { key: 'food', strong: /\b(?:kopi|coffee|restoran|restaurant|bakery|kfc|mcdonalds|pizza|warung makan|rumah makan|cafe|kedai|sate|bakso|boba|donat|bubur|nasi goreng|ayam goreng|ayam geprek|mie ayam|martabak|bakmi|gofood|grabfood|shopeefood)\b/, aliases: /\b(?:makanan|makan|minuman|food|beverage|kuliner)\b/ },
  { key: 'transport', strong: /\b(?:spbu|pertamina|pertalite|pertamax|bensin|bbm|parkir|parking|gojek|grabcar|gocar|taksi|taxi|tiket kereta|tiket bus|toll|parkir kendaraan)\b/, aliases: /\b(?:transport\w*|kendaraan|bensin|bbm|parkir)\b/ },
  { key: 'shopping', strong: /\b(?:alfamart|indomaret|supermarket|minimarket|hypermart|superindo|super indo|shopee|tokopedia|grocery)\b/, aliases: /\b(?:belanja|shopping|groceries|sembako)\b/ },
  { key: 'bills', strong: /\b(?:pln|pdam|indihome|biznet|tagihan listrik|tagihan air|tagihan internet|token listrik|electricity|water utility)\b/, aliases: /\b(?:tagihan|listrik|internet|utilities|bills)\b/ },
  { key: 'entertainment', strong: /\b(?:cinema xxi|bioskop|cinepolis|cgv|netflix|spotify|tiket konser|tiket bioskop)\b/, aliases: /\b(?:hiburan|entertainment|bioskop)\b/ },
  { key: 'health', strong: /\b(?:apotek|apotik|pharmacy|farmasi|klinik|clinic|rumah sakit|hospital|kimia farma|guardian pharmacy)\b/, aliases: /\b(?:kesehatan|health|medis|obat|apotek)\b/ },
  { key: 'education', strong: /\b(?:biaya sekolah|uang sekolah|spp|uang kuliah|bimbingan belajar|biaya kursus|tuition)\b/, aliases: /\b(?:pendidikan|education|sekolah|kuliah|kursus)\b/ },
]

export function keywords(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

function receiptCategory(lines: string[], merchant: string | undefined, brandHint: HintKey | undefined, categories: Category[]) {
  const merchantText = keywords(merchant ?? '')
  const body = keywords(lines.join(' '))
  const active = categories.filter(category => category.type === 'expense' && !category.archived)
  const custom = active.filter(category => {
    const name = keywords(category.name)
    if (category.nameKey || name.length < 4 || /^(?:lainnya|other|pengeluaran|expenses?|umum|general)$/.test(name)) return false
    return (' ' + body + ' ').includes(' ' + name + ' ')
  })
  const merchantMatches = custom.filter(category => (' ' + merchantText + ' ').includes(' ' + keywords(category.name) + ' '))
  if (merchantMatches.length === 1) return merchantMatches[0].id
  if (merchantMatches.length > 1) return

  const brandHints = hints.filter(hint => hint.key === brandHint)
  const merchantHints = brandHints.length ? brandHints : hints.filter(hint => hint.strong.test(merchantText))
  const matches = merchantHints.length ? merchantHints : hints.filter(hint => hint.strong.test(body))
  if (matches.length > 1) return
  const hint = matches[0]
  const specific = hint ? custom.filter(category => hint.aliases.test(keywords(category.name))) : custom
  if (specific.length === 1) return specific[0].id
  if (specific.length > 1 || !hint) return
  const defaultMatch = active.find(category => category.nameKey === 'category.' + hint.key)
  if (defaultMatch) return defaultMatch.id
  const aliases = active.filter(category => hint.aliases.test(keywords(category.name)))
  if (aliases.length === 1) return aliases[0].id
}

// The section of a receipt that lists goods ends where its totals begin.
const itemsEnd = /^(?:sub ?total|total|grand total|harga jual|jumlah (?:bayar|tagihan|item)|item\(?s\)?\s*:|qty\(?s\)?\s*:)/i
const notItem = new RegExp('\\b(?:' + [
  'total', 'sub ?total', 'ppn', 'pb1', 'pajak', 'tax', 'vat', 'service', 'svc', 'biaya', 'ongkos', 'ongkir', 'diskon', 'disc(?:ount)?',
  'potongan', 'hemat', 'voucher', 'promo', 'offer', 'nett?', 'tunai', 'cash', 'kembali(?:an)?', 'change', 'debit', 'kredit', 'credit',
  'go-?pay', 'ovo', 'dana', 'shopee ?pay', 'qris', 'linkaja', '(?:di)?bayar', 'nominal', 'admin', 'saldo', 'harga', 'tarif', 'npwp',
  'jl', 'jalan', 'gedung', 'ruko', 'lantai', 'lt', 'kav', 'blok', 'rt', 'rw', 'kel', 'kec', 'kota', 'kab',
  'merchant', 'pedagang', 'penerima', 'tujuan', 'lokasi', 'telp?', 'phone', 'hp', 'wa', 'kasir', 'bon', 'meja', 'pax', 'durasi', 'volume', 'invoice', 'tgl', 'tanggal', 'waktu', 'no',
].join('|') + ')\\b', 'i')
const productLabel = /^(?:nama (?:produk|barang|item)|produk|barang)\s*[:=]\s*(.+)$/i
// A price printed with thousands separators, which OCR may read with letters for zeros.
const linePrice = /(?:^|\s)(?:rp\.?\s*)?\d{1,3}(?:[.,][\doOeEaQD@]{3})+(?:[.,]0{2})?$/i
// "1 X 84.000", which marks an item line even when OCR cut or moved its price.
const quantityPrice = /(?:^|\s)\d{1,3}\s*[x×]\s*(?:rp\.?\s*)?\d/i
// A word of three letters or more, so a product code such as "GG074" does not count as a name.
const wordy = /(?:^|[^a-z0-9])[a-z]{3,}(?=[^a-z0-9]|$)/i

/** What is left of an item line once its quantity and prices are removed. */
function itemName(line: string) {
  let name = line.replace(/^\d{1,2}\s*[x×]?\s+(?=[a-z])/i, '').replace(/\s+\d{1,3}\s*[x×]\s*(?:rp\.?\s*)?\d.*$/i, '')
  while (linePrice.test(name)) name = name.replace(linePrice, '')
  name = name.replace(/\s+(?:@\s*)?\d{1,3}\s*[x×@]?$/i, '').replace(/\s+[x×@]$/i, '')
  return name.replace(/^[\s*:=#-]+|[\s*:=#-]+$/g, '')
}

const priced = (line: string) => linePrice.test(line) || quantityPrice.test(line)

/** The name printed above a barcode and price line, skipping prices OCR split onto lines of their own. */
function nameAbove(section: string[], index: number, previous: number) {
  const above: string[] = []
  for (let at = index - 1; at > previous && above.length < 2; at--) {
    const line = section[at]
    if (!wordy.test(line) && linePrice.test(line)) continue
    above.unshift(line)
  }
  const found = above.find(line => wordy.test(line) && !notItem.test(line) && !priced(line))
  return found ? itemName(found) : ''
}

/** Goods listed above the totals: a priced line, or the name printed just above its barcode and price. */
function receiptItems(lines: string[]) {
  const items: string[] = []
  const end = lines.findIndex(line => itemsEnd.test(line))
  const section = end < 0 ? lines : lines.slice(0, end)
  let previous = -1
  for (const [index, line] of section.entries()) {
    const labelled = productLabel.exec(line)
    if (labelled) {
      items.push(labelled[1].trim())
      continue
    }
    if (!priced(line) || notItem.test(line) || /-\s*(?:rp\.?\s*)?\d[\d.,]*$/i.test(line) || parseDate(line)) continue
    let name = itemName(line)
    // A bare amount is not an item; a barcode and quantity line takes its name from above.
    if (!name) continue
    if (!wordy.test(name)) name = nameAbove(section, index, previous)
    previous = index
    if (wordy.test(name)) items.push(name)
  }
  const seen = new Set<string>()
  return items.filter(item => !seen.has(item.toLowerCase()) && Boolean(seen.add(item.toLowerCase()))).slice(0, 20)
}

/** The note for a scanned receipt: the shop, then what was bought. */
export function receiptNote({ merchant, items = [] }: Pick<ReceiptDraft, 'merchant' | 'items'>, more: (count: number) => string) {
  const shown = items.slice(0, 8).join(', ') + (items.length > 8 ? ', ' + more(items.length - 8) : '')
  const note = merchant && shown ? `${merchant}: ${shown}` : merchant ?? shown
  return note.slice(0, 500)
}

export function readReceiptDraft(text: string, categories: Category[]): ReceiptDraft {
  const lines = text.slice(0, 40_000).normalize('NFKC').split(/\r?\n/)
    .map(line => line.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, 300)
  const qrPayment = lines.slice(0, 18).some(line => /\bqris\b/i.test(line))
  const needsTransactionType = !qrPayment && lines.slice(0, 18).some(line =>
    /^(?:bukti transfer|m-?transfer|transfer (?:berhasil|sukses|antarbank|antar bank|gagal|pending)|nominal transfer|jumlah transfer|transfer amount)\b/i.test(line))
  const failureStatus = '(?:belum (?:dibayar|berhasil)|menunggu|dalam proses|gagal|ditolak|dibatalkan|kedaluwarsa|pending|failed|cancelled|expired)'
  const prefixedFailure = new RegExp('^(?:status(?: transaksi| pembayaran)?|pembayaran|transfer|transaksi|payment|transaction)\\s*[:=-]?\\s*' + failureStatus + '\\b', 'i')
  const standaloneFailure = new RegExp('^' + failureStatus + '\\s*[.!]?$', 'i')
  if (lines.some(line => prefixedFailure.test(line) ||
    ((qrPayment || needsTransactionType) && standaloneFailure.test(line)))) {
    return { unconfirmedPayment: true }
  }

  const labels = needsTransactionType ? transferLabels : qrPayment
    ? [...totalLabels, /^(?:nominal|jumlah|amount)(?![a-z])/i, itemCountTotal] : [...totalLabels, itemCountTotal]
  const tender: Tender = needsTransactionType ? {} : receiptTender(lines)
  const totals = labeledAmounts(lines, labels)
  let { amount, candidates } = decideAmount(totals, tender)
  if (!needsTransactionType) {
    const figures: Reading[] = [
      ...totals.map(value => ({ value, weight: 2 })),
      ...(tender.paid !== undefined ? [{ value: tender.paid, weight: 2 }] : []),
      ...lines.flatMap(line => {
        const value = trailingAmount(line, readLooseAmount)
        return value === undefined ? [] : [{ value, weight: 1 }]
      }),
    ]
    const checked = checkedAmount(lines, figures)
    if (checked) ({ amount, candidates } = checked)
  }
  if (amount === undefined && !candidates && (qrPayment || needsTransactionType)) {
    const standalone = standaloneAmounts(lines)
    if (standalone.length === 1) amount = standalone[0]
    else if (standalone.length > 1) candidates = standalone
  }
  const date = receiptDate(lines)
  const brand = needsTransactionType ? undefined : findBrand(lines)
  const merchant = needsTransactionType ? undefined : receiptMerchant(lines, brand, /\b(?:mufg|danamon)\b/i.test(text))
  const categoryId = needsTransactionType ? undefined : receiptCategory(lines, merchant, brand?.hint, categories)
  const items = needsTransactionType ? [] : receiptItems(lines)
  const fee = needsTransactionType ? labeledAmounts(lines, [/^(?:biaya (?:admin|transfer)|administration fee|transfer fee)\b/i]) : []
  return {
    ...(amount !== undefined && { amount }),
    ...(candidates && { amountCandidates: candidates }),
    ...(date !== undefined && { date }),
    ...(merchant !== undefined && { merchant }),
    ...(items.length > 0 && { items }),
    ...(categoryId !== undefined && { categoryId }),
    // "Dana" can be a fragment of a Danamon watermark rather than the DANA wallet.
    ...(tender.payment !== undefined && !(tender.payment === 'dana' && /danamon/i.test(text)) && { payment: tender.payment }),
    ...(needsTransactionType && { needsTransactionType: true }),
    ...(fee.length === 1 && { fee: fee[0] }),
  }
}
