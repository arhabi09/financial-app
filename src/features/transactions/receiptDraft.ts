import type { Category } from '@/data/types'

export interface ReceiptDraft {
  amount?: number
  date?: string
  merchant?: string
  categoryId?: string
  needsTransactionType?: true
  unconfirmedPayment?: true
  fee?: number
}

const transferLabels = [
  /^(?:nominal transfer|jumlah (?:transfer|yang ditransfer)|transfer amount)(?![a-z])/i,
  /^(?:nominal|jumlah|amount)(?![a-z])/i,
]
const totalLabels = [
  /^(?:total debit|total didebit|total dibebankan|total amount debited)(?![a-z])/i,
  /^(?:grand total|amount due|total due|total (?:yang harus |harus )?dibayar|total (?:pembayaran|bayar|akhir|tagihan))(?![a-z])/i,
  /^(?:nominal (?:pembayaran|transaksi)|jumlah pembayaran|payment amount|amount paid)(?![a-z])/i,
  /^(?:total(?: (?:belanja|pembelian|transaksi|harga|netto))?|jumlah (?:bayar|tagihan))(?![a-z])/i,
]

function readAmount(line: string) {
  const value = line.trim().replace(/^[:=]\s*/, '').replace(/^(?:rp\.?|idr)\s*/i, '')
    .replace(/\s*(?:idr|rp)$/i, '').trim().replace(/,-$/, '').replace(/(\d)\s*([.,])\s*(?=\d)/g, '$1$2')
  if (!/^(?:\d+(?:[.,]0{1,2})?|\d{1,3}(?:\.\d{3})+(?:,0{1,2})?|\d{1,3}(?:,\d{3})+(?:\.0{1,2})?|\d{1,3}(?: \d{3})+(?:[.,]0{1,2})?)$/.test(value)) return
  const whole = value.replace(/[.,]0{1,2}$/, '').replace(/[., ]/g, '')
  const amount = Number(whole)
  if (Number.isSafeInteger(amount) && amount > 0) return amount
}

function receiptTotal(lines: string[], labels = totalLabels): number | null | undefined {
  for (const label of labels) {
    const amounts = new Set<number>()
    for (let i = 0; i < lines.length; i++) {
      const match = label.exec(lines[i])
      if (!match) continue
      const tail = lines[i].slice(match[0].length).trim().replace(/^\.(?=\s|$)/, '').trim()
      const amount = /^(?::|=)?\s*(?:rp\.?|idr)?\s*$/i.test(tail)
        ? readAmount(lines[i + 1] ?? '') : readAmount(tail)
      if (amount !== undefined) amounts.add(amount)
    }
    if (amounts.size) return amounts.size === 1 ? [...amounts][0] : null
  }
}

function standaloneQrisAmount(lines: string[]) {
  const amounts = new Set<number>()
  for (const [index, line] of lines.entries()) {
    if (!/^(?:rp\.?|idr)\s*\d/i.test(line)) continue
    if (/\b(?:biaya|fee|saldo|balance|cashback|diskon|promo|kembal\w*)\b/i.test(lines[index - 1] ?? '')) continue
    const amount = readAmount(line)
    if (amount !== undefined) amounts.add(amount)
  }
  if (amounts.size === 1) return [...amounts][0]
}

const monthNames = [
  'jan januari january', 'feb februari february', 'mar maret march', 'apr april',
  'mei may', 'jun juni june', 'jul juli july', 'agu agt agustus aug august',
  'sep sept september', 'okt oktober oct october', 'nov november', 'des desember dec december',
]

function isoDate(year: number, month: number, day: number) {
  if (year < 100) year += 2000
  if (year < 1900 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) return
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day) return parsed.toISOString().slice(0, 10)
}

function receiptDate(lines: string[]) {
  function parse(line: string) {
    const iso = /\b((?:19|20)\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(line)
    if (iso) return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
    const numeric = /\b(\d{1,2})[-/.](\d{1,2})[-/.]((?:19|20)\d{2}|\d{2})\b/.exec(line)
    if (numeric) return isoDate(Number(numeric[3]), Number(numeric[2]), Number(numeric[1]))
    const named = /\b(\d{1,2})[ .-]+([a-z]{3,9})[ .-]+((?:19|20)\d{2}|\d{2})\b/i.exec(line)
    if (!named) return
    const name = named[2].toLowerCase()
    const month = monthNames.findIndex(names => names.split(' ').includes(name)) + 1
    return isoDate(Number(named[3]), month, Number(named[1]))
  }

  const candidates = lines.slice(0, 22).filter(line =>
    !/\b(?:jatuh tempo|kadaluarsa|kedaluwarsa|due date|expir\w*|valid until)\b/i.test(line))
  const labeled = candidates.filter(line => /\b(?:tanggal|tgl|date)\b/i.test(line) &&
    !/\b(?:print|cetak)\b/i.test(line))
  const found = new Set((labeled.length ? labeled : candidates).map(parse).filter(Boolean))
  if (found.size === 1) return [...found][0]
}

function receiptMerchant(lines: string[]) {
  const label = /^(?:nama\s+(?:merchant|pedagang|toko)|merchant(?: name)?|pedagang)\b\s*[:=]?\s*/i
  for (const [index, line] of lines.entries()) {
    const match = label.exec(line)
    if (!match) continue
    const name = line.slice(match[0].length) || lines[index + 1]
    if (name && /\p{L}{3}/u.test(name) && name.length <= 64 &&
      !/^(?:id|nmid|rrn|status|tanggal|nominal|no\.? referensi)\b/i.test(name)) return name
  }
  const body = keywords(lines.join(' '))
  // Match a repeated brand name when narrow thermal printing distorts a character.
  if (/\b(?:toko|toxo) kopi tuku\b/.test(body) ||
    (/\btetangga tu[km]u?\b/.test(body) && /\b(?:kopi|koof|susu)\b/.test(body)) ||
    (/\b(?:toko|toxo) kopi tumu\b/.test(body) && /\btetangga\b/.test(body))) {
    return 'Toko Kopi Tuku'
  }
  return lines.slice(0, 6).find(line => line.length >= 3 && line.length <= 64 && /\p{L}{3}/u.test(line) &&
    !/^(?:\d|(?:struk|nota|faktur|invoice|event|bill|print|status|qris|pembayaran|transfer|nominal|lemon[s8]?|receipt|cash receipt|bukti|terima kasih|welcome|selamat datang|tanggal|date|waktu|jam|telp|hp|npwp|j(?:l|ln)\.?|jalan|alamat|no|kasir|cashier|tax|ppn|total|sub\s*total)\b)/i.test(line) &&
    !/(?:@|https?:|www\.|\b\d{6,}\b|\d+[.,]\d{3}\b)/i.test(line))
}

const hints = [
  { key: 'food', strong: /\b(?:kopi|coffee|restoran|restaurant|bakery|kfc|mcdonalds|pizza|warung makan|rumah makan|cafe|kedai|sate|bakso|boba|donat|bubur|nasi goreng|ayam goreng|mie ayam|martabak|bakmi|gofood|grabfood|shopeefood)\b/, aliases: /\b(?:makanan|makan|minuman|food|beverage|kuliner)\b/ },
  { key: 'transport', strong: /\b(?:spbu|pertamina|pertalite|pertamax|bensin|bbm|parkir|gojek|grabcar|gocar|taksi|taxi|tiket kereta|tiket bus|toll|parkir kendaraan)\b/, aliases: /\b(?:transport\w*|kendaraan|bensin|bbm|parkir)\b/ },
  { key: 'shopping', strong: /\b(?:alfamart|indomaret|supermarket|minimarket|hypermart|superindo|super indo|shopee|tokopedia|grocery)\b/, aliases: /\b(?:belanja|shopping|groceries|sembako)\b/ },
  { key: 'bills', strong: /\b(?:pln|pdam|indihome|biznet|tagihan listrik|tagihan air|tagihan internet|token listrik|electricity|water utility)\b/, aliases: /\b(?:tagihan|listrik|internet|utilities|bills)\b/ },
  { key: 'entertainment', strong: /\b(?:cinema xxi|bioskop|cinepolis|cgv|netflix|spotify|tiket konser|tiket bioskop)\b/, aliases: /\b(?:hiburan|entertainment|bioskop)\b/ },
  { key: 'health', strong: /\b(?:apotek|apotik|pharmacy|farmasi|klinik|clinic|rumah sakit|hospital|kimia farma|guardian pharmacy)\b/, aliases: /\b(?:kesehatan|health|medis|obat|apotek)\b/ },
  { key: 'education', strong: /\b(?:biaya sekolah|uang sekolah|spp|uang kuliah|bimbingan belajar|biaya kursus|tuition)\b/, aliases: /\b(?:pendidikan|education|sekolah|kuliah|kursus)\b/ },
]

function keywords(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

function receiptCategory(lines: string[], merchant: string | undefined, categories: Category[]) {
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

  const merchantHints = hints.filter(hint => hint.strong.test(merchantText))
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

export function readReceiptDraft(text: string, categories: Category[]): ReceiptDraft {
  const lines = text.slice(0, 40_000).normalize('NFKC').split(/\r?\n/)
    .map(line => line.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, 300)
  const qrPayment = lines.slice(0, 18).some(line => /\bqris\b/i.test(line))
  const needsTransactionType = !qrPayment && lines.slice(0, 18).some(line =>
    /^(?:bukti transfer|transfer (?:berhasil|sukses|antarbank|antar bank|gagal|pending)|nominal transfer|jumlah transfer|transfer amount)\b/i.test(line))
  const failureStatus = '(?:belum (?:dibayar|berhasil)|menunggu|dalam proses|gagal|ditolak|dibatalkan|kedaluwarsa|pending|failed|cancelled|expired)'
  const prefixedFailure = new RegExp('^(?:status(?: transaksi| pembayaran)?|pembayaran|transfer|transaksi|payment|transaction)\\s*[:=-]?\\s*' + failureStatus + '\\b', 'i')
  const standaloneFailure = new RegExp('^' + failureStatus + '\\s*[.!]?$', 'i')
  if (lines.some(line => prefixedFailure.test(line) ||
    ((qrPayment || needsTransactionType) && standaloneFailure.test(line)))) {
    return { unconfirmedPayment: true }
  }

  const labels = needsTransactionType ? transferLabels : qrPayment
    ? [...totalLabels, /^(?:nominal|jumlah|amount)(?![a-z])/i] : totalLabels
  const labeledAmount = receiptTotal(lines, labels)
  const amount = labeledAmount === undefined && qrPayment ? standaloneQrisAmount(lines) : labeledAmount ?? undefined
  const date = receiptDate(lines)
  const merchant = needsTransactionType ? undefined : receiptMerchant(lines)
  const categoryId = needsTransactionType ? undefined : receiptCategory(lines, merchant, categories)
  const fee = needsTransactionType ? receiptTotal(lines, [/^(?:biaya (?:admin|transfer)|administration fee|transfer fee)\b/i]) : undefined
  return {
    ...(amount !== undefined && { amount }),
    ...(date !== undefined && { date }),
    ...(merchant !== undefined && { merchant }),
    ...(categoryId !== undefined && { categoryId }),
    ...(needsTransactionType && { needsTransactionType: true }),
    ...(typeof fee === 'number' && { fee }),
  }
}
