import { parseOcbc, type Fragment } from './ocbcStatement'

const header = [
  'Bank OCBC NISP',
  'No Rekening / Account Number : 111111112222',
  'Mata Uang / Currency : IDR',
  'Tgl Trans / Tgl Efektif / Deskripsi / Debet / Kredit / Saldo /',
  'Trans Date Value Date Description Debit Credit Balance',
]
const opening = 'Saldo Awal 100,000.00'
const debit = '01-Aug-2026 02-Aug-2026 Kopi 25,000.00 0.00 75,000.00'
const credit = '03-Aug-2026 03-Aug-2026 Gaji 0.00 125,000.00 200,000.00'
const closing = 'Saldo Akhir 200,000.00'
function page(...rows: string[]): Fragment[] {
  return rows.map((text, i) => ({ text, x: 20, y: 810 - i * 15 }))
}

test('reads transaction dates across pages, sorts fragments and masks account details', () => {
  const first = page(...header, opening)
  first.push(
    { x: 420, y: 695, text: '25,000.00 0.00 75,000.00' },
    { x: 20, y: 696, text: '01-Aug-2026 02-Aug-2026 Kopi' },
    { x: 180, y: 679, text: 'Ref 111111112222' },
  )
  const result = parseOcbc([first, page(...header, credit, closing)])
  expect(result).toEqual([
    {
      suffix: '2222',
      opening: 100000,
      entries: [
        { date: '2026-08-01', note: 'Kopi Ref ••••', debit: 25000, credit: 0, balance: 75000 },
        { date: '2026-08-03', note: 'Gaji', debit: 0, credit: 125000, balance: 200000 },
      ],
    },
  ])
})
test('isolates IDR accounts and omits non-IDR sections', () => {
  const result = parseOcbc([
    page(...header, 'Currency: USD', opening, debit, credit, closing, ...header, opening, debit, credit, closing),
    page(...header, 'Account Number: 999999993333', 'Currency: IDR', opening, debit, credit, closing),
  ])
  expect(result.map((s) => s.suffix)).toEqual(['2222', '3333'])
})
test('accepts Indonesian formatting and an empty credit cell only with matching balance', () => {
  const [account] = parseOcbc([
    page(...header, 'Saldo Awal 100.000,00', '01-Des-2026 Belanja 5.000,00 95.000,00', 'Saldo Akhir 95.000,00'),
  ])
  expect(account.entries[0]).toMatchObject({ date: '2026-12-01', debit: 5000, balance: 95000 })
})
test.each([
  [[], 'scan'],
  [[page('Unrelated PDF')], 'unsupported'],
  [[page(...header, 'Currency: SGD', opening, debit, credit, closing)], 'currency'],
  [[page(...header, opening, 'Saldo Akhir 100,000.00')], 'empty'],
  [[page(...header, opening, debit, credit)], 'incomplete'],
  [[page(...header, opening, debit, 'Saldo Akhir 70,000.00')], 'incomplete'],
  [[page(...header, opening, credit, closing)], 'incomplete'],
  [[page(...header, opening, debit.replace('01-Aug', '31-Feb'), credit, closing)], 'incomplete'],
  [[page(...header, opening, debit.replace('25,000.00', '25,000.25'), credit, closing)], 'fraction'],
  [[page(...header, opening, debit.replace(' 0.00 ', ' 5.00 '), credit, closing)], 'incomplete'],
] as [Fragment[][], string][])('refuses unsafe statement %#', (pages, reason) => {
  expect(() => parseOcbc(pages)).toThrow(reason)
})
