import { receiptAiFields, parseReceiptPrivateWords } from './receiptPrivacy'

test.each([
  ['TOKO KOPI TUKU\nEs Kopi 2 x 25.000\nSUBTOTAL 50.000\nTOTAL', { merchant: 'Tuku', items: ['Es Kopi'] }],
  ['STRUK BELANJA\nEs Kopi 2 x 25.000\nTOTAL 50.000', { amount: 50000, items: ['Es Kopi'] }],
  ['STRUK BELANJA\nQTY HARGA\nGG074 2 x 25.000\nTOTAL 50.000\nQRIS', { amount: 50000, merchant: 'Tuku' }],
])('offers a review for an identifiable store receipt with a missing field: %s', (text, draft) => {
  expect(receiptAiFields(text, draft)).not.toHaveLength(0)
})

test.each([
  'Bukti Pembayaran QRIS\nNama Merchant: Indomaret\nSubtotal 50.000\nTotal 50.000',
  'TRANSFER BERHASIL\nNominal Transfer 50.000\nTotal 50.000',
  'Status Transaksi: Berhasil\nNomor Referensi 513254894\nTotal 50.000',
  'Nama Merchant: Apotek Sehat\nNominal Rp75.000\nQRIS',
  'Apotek Sehat\n50.000',
])('keeps a payment proof or an ambiguous scan local: %s', text => {
  expect(receiptAiFields(text, { merchant: 'Tuku' })).toHaveLength(0)
})

test('requests AI even if local OCR already found a total', () => {
  const text = 'STRUK BELANJA\nEs Kopi 2 x 25.000\nTOTAL 50.000'
  expect(receiptAiFields(text, { merchant: 'Tuku', amount: 50000, items: ['Es Kopi'] })).toEqual(['amountIdr', 'merchant', 'items'])
  expect(receiptAiFields('STRUK BELANJA\nTOTAL 50.000', { merchant: 'Tuku', amount: 50000 })).toEqual(['amountIdr', 'merchant', 'items'])
})

test('trims and deduplicates private words while preserving account number zeros', () => {
  expect(parseReceiptPrivateWords('  Nama Saya  \n\n000123456\nNama Saya')).toEqual(['Nama Saya', '000123456'])
  expect(parseReceiptPrivateWords('')).toEqual([])
})
