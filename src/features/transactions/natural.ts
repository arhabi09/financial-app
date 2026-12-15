import type { Category, Transaction, Wallet } from '@/data/types'
import { localToday } from '@/lib/date'
import { suggestFromHistory } from './receiptHistory'

const categoriesByWord: [RegExp, string][] = [
  [/\b(gaji|salary|payroll)\b/, 'salary'],
  [/\bbonus\b/, 'bonus'],
  [/\b(admin|administrasi)\b/, 'adminFee'],
  [/\b(makan|kopi|sarapan|minum|bakso|nasi|resto|cafe)\b/, 'food'],
  [/\b(parkir|bensin|gojek|grab|ojek|tol|spbu)\b/, 'transport'],
  [/\b(belanja|indomaret|alfamart|shopee)\b/, 'shopping'],
  [/\b(listrik|wifi|tagihan)\b/, 'bills'],
]

export function suggestCategory(note: string, type: string, categories: Category[]) {
  const text = note.toLowerCase()
  const key = categoriesByWord.find(([pattern]) => pattern.test(text))?.[1]
  const active = categories.filter((c) => c.type === type && !c.archived)
  return (
    active.find((c) => !c.nameKey && (' ' + text + ' ').includes(' ' + c.name.toLowerCase() + ' ')) ??
    active.find((c) => key && c.nameKey === 'category.' + key)
  )?.id
}

const digits = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan']
function spoken(text: string) {
  return text
    .replace(
      /\b(sepuluh|sebelas|seratus|seribu|sejuta)\b/g,
      (word) =>
        ({
          sepuluh: 'satu puluh',
          sebelas: 'satu belas',
          seratus: 'satu ratus',
          seribu: 'satu ribu',
          sejuta: 'satu juta',
        })[word]!,
    )
    .replace(/\b(?:nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan)\b/g, (word) =>
      String(digits.indexOf(word)),
    )
    .replace(/\b(\d) belas\b/g, '1$1')
    .replace(/\b(\d) puluh(?: (\d)\b)?/g, (_, a, b) => a + (b ?? '0'))
    .replace(/\b(\d) ratus(?: (\d{1,2})\b)?/g, (_, a, b) => a + (b ?? '').padStart(2, '0'))
    .replace(/\b(\d+) setengah (juta|ribu)\b/g, '$1,5 $2')
    .replace(/\b(\d+) (juta|ribu) setengah\b/g, '$1,5 $2')
    .replace(/\bsetengah (juta|ribu)\b/g, '0,5 $1')
    .replace(/(\d) koma (\d)/g, '$1,$2')
}

function money(text: string) {
  const values: number[] = []
  let lastScale = Infinity
  let end = -1
  const rest = text.replace(
    /(?:rp\s*)?[-+]?\d+(?:[.,]\d+)*(?:\s*(?:rb|ribu|k|jt|juta))?\b/gi,
    (raw: string, index: number) => {
      const number = raw
        .replace(/^rp\s*/i, '')
        .trim()
        .toLowerCase()
      const scale = /(?:jt|juta)$/.test(number) ? 1e6 : /(?:k|rb|ribu)$/.test(number) ? 1e3 : 1
      const part = number.replace(/\s*[a-z]+$/, '').replace(/,0{1,2}$/, '')
      const value =
        scale === 1 && /^(?:\d{1,3}(\.\d{3})+|[1-9]\d{0,2}(,\d{3})+)$/.test(part)
          ? Number(part.replace(/[.,]/g, ''))
          : /^\d+(,\d+)?$/.test(part)
            ? Number(part.replace(',', '.')) * scale
            : NaN
      if (end >= 0 && /^\s+$/.test(text.slice(end, index)) && scale < lastScale && value < lastScale)
        values[values.length - 1] += value
      else values.push(value)
      lastScale = scale
      end = index + raw.length
      return ' '
    },
  )
  if (values.length !== 1 || !Number.isSafeInteger(values[0]) || values[0] <= 0) throw Error('amount')
  return { amount: values[0], rest }
}

function walletMatch(text: string, wallets: Wallet[]) {
  const phrase = ' ' + text.trim().replace(/\s+/g, ' ') + ' '
  const exact = wallets.filter((w) =>
    phrase.includes(' ' + w.name.toLowerCase().replace(/\bgo pay\b/g, 'gopay') + ' '),
  )
  const matches = exact.length
    ? exact
    : wallets.filter(
        (w) =>
          w.name
            .toLowerCase()
            .split(' ')
            .some((word) => word.length >= 3 && phrase.includes(' ' + word + ' ')) ||
          (w.type === 'cash' && /\b(tunai|cash)\b/.test(text)),
      )
  return { id: matches.length === 1 ? matches[0].id : undefined, ambiguous: matches.length > 1 }
}

export function parseNatural(
  input: string,
  data: { wallets: Wallet[]; categories: Category[]; items: Transaction[] },
  today = localToday(),
) {
  let date = today
  let text = input
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]$/, '')
    .replace(/\brp\.\s*(?=\d)/g, 'rp ')
    .replace(/\bgo pay\b/g, 'gopay')
    .replace(/\bb c a\b/g, 'bca')
    .replace(/\bo c b c\b/g, 'ocbc')
    .replace(/\bb r i\b/g, 'bri')
    .replace(/\bshopee pay\b/g, 'shopeepay')
    .replace(/\b(\d+)\s+(ribu|juta)\s+rupiah\b/g, '$1 $2')
    .replace(/,(?=\s)/g, '')
  if (/\bkemarin\b/.test(text)) date = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10)
  const months = 'januari februari maret april mei juni juli agustus september oktober november desember'.split(
    ' ',
  )
  text = text
    .replace(/\b(\d{1,2}) ([a-z]+)(?: (\d{4}))?\b/g, (all, d, m, y) =>
      months.includes(m) ? [d, months.indexOf(m) + 1, y ?? today.slice(0, 4)].join('/') : all,
    )
    .replace(/\b(\d{1,4})[/-](\d{1,2})[/-](\d{1,4})\b/g, (_, a, m, b) => {
      const [y, d] = a.length === 4 ? [a, b] : [b, a]
      date = [y, m.padStart(2, '0'), d.padStart(2, '0')].join('-')
      if (
        y === '0000' ||
        y.length !== 4 ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date
      )
        throw Error('date')
      return ' '
    })
    .replace(/\b(hari ini|kemarin|tanggal)\b/g, '')
  const type = /\b(transfer|tf|top ?up)\b/.test(text)
    ? 'transfer'
    : /\b(gaji|bonus|pemasukan|terima|masuk)\b/.test(text)
      ? 'income'
      : 'expense'
  const parts = spoken(text)
    .replace(/\b\d+ (buah|pcs|porsi|gelas|bungkus|liter|kg|biji)\b/g, '')
    .split(/\b(?:biaya )?admin\b/)
  if (parts.length > 2) throw Error('amount')
  const fee = type === 'transfer' && parts.length === 2 ? money(parts[1]).amount : 0
  const { amount, rest } = money(type === 'transfer' ? parts[0] : parts.join(' admin '))
  const active = data.wallets.filter((w) => !w.archived)
  const [from, to] = type === 'transfer' ? rest.split(/\bke\b/) : [rest, '']
  const source = walletMatch(from, active)
  const missing =
    !source.id &&
    (walletMatch(from, data.wallets).id || /\b(pake|pakai|dari|bca|bri|ocbc|mandiri|dana|gopay|shopeepay|tunai)\b/.test(from))
  const target = walletMatch(to ?? '', active)
  let note = rest
    .replace(/\b(pakai|pake|dari|ke|rupiah|transfer|tf)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  for (const w of active)
    if (w.id === source.id || w.id === target.id) note = note.replace(w.name.toLowerCase(), '').trim()
  const history = type === 'expense' ? suggestFromHistory(note, { ...data, transactions: data.items }) : {}
  return {
    type,
    amount,
    date,
    fee,
    note,
    walletId: source.id ?? (!source.ambiguous && !missing ? history.walletId : undefined),
    toWalletId: target.id !== source.id ? target.id : undefined,
    ambiguous: source.ambiguous || target.ambiguous,
    missing: Boolean(missing),
    categoryId: history.categoryId ?? suggestCategory(note, type, data.categories),
  } as const
}
