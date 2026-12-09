import { buildDefaultCategories } from '@/data/defaults'
import { readReceiptDraft, receiptNote } from './receiptDraft'

const categories = buildDefaultCategories()

test('chooses the final Indonesian total instead of subtotal, tender or change', () => {
  const receipt = [
    'KOPI KENANGAN', 'Jl. Merdeka No. 10', 'Tanggal: 09/12/2026 17:24',
    'Es kopi susu 32.000', 'Sub total 32.000', 'PPN 3.200', 'TOTAL BAYAR Rp35.200, 00',
    'Tunai 100.000', 'Kembalian 64.800',
  ].join('\n')
  expect(readReceiptDraft(receipt, categories)).toEqual({
    amount: 35200, date: '2026-12-09', merchant: 'Kopi Kenangan', items: ['Es kopi susu'], categoryId: 'default-food', payment: 'cash',
  })
})

test('recognizes a merchant-specific custom category and excludes archived and income categories', () => {
  const custom = { ...categories[0], id: 'fuel', nameKey: undefined, name: 'Bensin' }
  const receipt = 'SPBU PERTAMINA\n7 Des 2026\nBensin Pertalite\nGrand total\n75,000'
  expect(readReceiptDraft(receipt, [...categories, custom])).toMatchObject({
    amount: 75000, date: '2026-12-07', categoryId: 'fuel',
  })
  expect(readReceiptDraft(receipt, [...categories, { ...custom, archived: true }]).categoryId).toBe('default-transport')
  expect(readReceiptDraft(receipt, [{ ...custom, type: 'income' }]).categoryId).toBeUndefined()
})

test('derives the amount paid from cash tendered minus change when no total was read', () => {
  expect(readReceiptDraft('SUBTOTAL 25.000\nTUNAI 100.000\nKEMBALI 75.000', categories)).toMatchObject({
    amount: 25000, payment: 'cash',
  })
})

test.each([
  'TOTAL ITEM 3\nTOTAL DISKON 5.000',
  'TOTAL 50.000\nTOTAL 75.000',
  'TOTAL Rp12.50',
  'TOTAL USD 100',
  'TOTAL -Rp 20.000',
])('keeps the amount empty when a payable Rupiah total is uncertain: %s', text => {
  expect(readReceiptDraft(text, categories).amount).toBeUndefined()
})

test('does not guess a category or normalize an impossible transaction date', () => {
  expect(readReceiptDraft('CV MAJU JAYA\n31/02/2026\nTOTAL 45.000', categories)).toEqual({
    merchant: 'CV MAJU JAYA', amount: 45000,
  })
})

test('understands Indonesian total-price wording and the whole-Rupiah suffix', () => {
  expect(readReceiptDraft('NASI GORENG\nTOTAL HARGA Rp25.000,-', categories)).toMatchObject({
    amount: 25000, categoryId: 'default-food',
  })
})

test('reads the labelled total on the same visual row even with punctuation from OCR', () => {
  expect(readReceiptDraft([
    'TOXO KOPI TUMU', 'EVENT 48', 'BILL: 06/03/24 13:09:08', 'Es Koof Susu Tetangga',
    'Sub Total 50,000', 'TOTAL. = 50,000', 'PB1 4,545', 'TUNAI 50,000',
    'TERIHA KASIH TETANGGA TUKU!',
  ].join('\n'), categories)).toEqual({
    amount: 50000, date: '2024-03-06', merchant: 'Toko Kopi Tuku', categoryId: 'default-food', payment: 'cash',
  })
})

test('recognizes a consistent date shared by the register and print timestamp', () => {
  expect(readReceiptDraft([
    'EVENT 48', 'BILL: 06/03/24 13:09:08', 'PRINT TIME: 06/03/2024 13:09:51',
    'Es Koof Susu Tetangga', 'TOTAL 50,000', 'Terima kasih, Tetangga Tuku!',
  ].join('\n'), categories)).toMatchObject({
    amount: 50000, date: '2024-03-06', merchant: 'Toko Kopi Tuku', categoryId: 'default-food',
  })
  expect(readReceiptDraft('Tanggal 08/03/2024\nPRINT TIME: 06/03/2024\nTOTAL 50,000', categories).date).toBe('2024-03-08')
})

test('reads a QRIS merchant payment and uses an explicitly labeled debit total', () => {
  expect(readReceiptDraft([
    'Bukti Pembayaran QRIS', 'Status: Berhasil', 'Nama Merchant: Apotek Sehat',
    'Tanggal: 2026-12-09', 'Nominal Pembayaran', 'Rp 87.500,00',
    'Biaya Admin Rp 2.500', 'Total Debit Rp 90.000', 'No Referensi: 908123456789',
  ].join('\n'), categories)).toEqual({
    amount: 90000, date: '2026-12-09', merchant: 'Apotek Sehat', categoryId: 'default-health',
  })
})

test('reads bank transfer principal without guessing type from the recipient or adding the fee', () => {
  expect(readReceiptDraft([
    'Transfer Berhasil', 'Bank Contoh', 'Tanggal 09 Des 2026', 'Penerima: Apotek Sehat',
    'Nominal Transfer: Rp 150.000', 'Biaya Admin: Rp 2.500', 'Total Debit: Rp 152.500',
  ].join('\n'), categories)).toEqual({
    amount: 150000, date: '2026-12-09', needsTransactionType: true, fee: 2500,
  })
})

test.each(['Status: Pending', 'Pembayaran Gagal', 'Status: Menunggu Pembayaran', 'Status: Dibatalkan'])(
  'marks payment proof with %s as unconfirmed',
  status => expect(readReceiptDraft('BUKTI BAYAR QRIS\n'+status+'\nNOMINAL Rp85.000', categories)).toEqual({ unconfirmedPayment: true }),
)

test.each([
  ['ALFAMART\nTanggal 09/12/2026\nSubtotal 95.000\nTotal Belanja 95.000\nBayar Tunai 100.000\nKembali 5.000', 95000, 'default-shopping'],
  ['SPBU PERTAMINA\n09 Des 2026\nPertalite 5L\nTotal Harga Rp50.000,-', 50000, 'default-transport'],
  ['TOKEN LISTRIK PLN\n09/12/2026\nTotal Bayar Rp52.500\nNomor Meter 12345678912', 52500, 'default-bills'],
])('reads thermal receipts from other categories', (imageText, amount, categoryId) => {
  expect(readReceiptDraft(imageText, categories)).toMatchObject({ amount, categoryId })
})

test('reads a standalone QRIS nominal without treating a QRIS payment as a wallet transfer', () => {
  expect(readReceiptDraft('Bukti Transfer QRIS\nMerchant: Kedai Ceria\nNominal\nRp25.000', categories))
    .toEqual({ amount: 25000, merchant: 'Kedai Ceria', categoryId: 'default-food' })
  expect(readReceiptDraft('Pembayaran QRIS\nPending\nNominal Rp25.000', categories))
    .toEqual({ unconfirmedPayment: true })
})

test('accepts a single standalone Rupiah figure for QRIS and ignores standalone fees', () => {
  expect(readReceiptDraft('QRIS BERHASIL\nRp41.000\nBiaya Admin\nRp2.500\nMerchant: Apotek Sehat', categories))
    .toMatchObject({ amount: 41000, categoryId: 'default-health' })
  expect(readReceiptDraft('QRIS BERHASIL\nRp41.000\nRp42.000', categories).amount).toBeUndefined()
  expect(readReceiptDraft('QRIS BERHASIL\nTotal 41.000\nTotal 42.000\nRp43.000', categories).amount).toBeUndefined()
})

test('writes the shop and the goods into the note, shortening a long list', () => {
  const more = (count: number) => `${count} lainnya`
  expect(receiptNote({ merchant: 'Indomaret', items: ['SARI ROTI TAWAR', 'INDOMILK UHT 1L'] }, more))
    .toBe('Indomaret: SARI ROTI TAWAR, INDOMILK UHT 1L')
  expect(receiptNote({ items: ['Teh Botol'] }, more)).toBe('Teh Botol')
  expect(receiptNote({ merchant: 'PLN' }, more)).toBe('PLN')
  const many = Array.from({ length: 11 }, (_, index) => `Barang ${index + 1}`)
  expect(receiptNote({ merchant: 'MR.DIY', items: many }, more)).toBe(`MR.DIY: ${many.slice(0, 8).join(', ')}, 3 lainnya`)
})
