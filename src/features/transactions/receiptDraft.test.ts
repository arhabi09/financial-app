import { buildDefaultCategories } from '@/data/defaults'
import { readReceiptDraft } from './receiptDraft'

const categories = buildDefaultCategories()

test('chooses the final Indonesian total instead of subtotal, tender or change', () => {
  const receipt = [
    'KOPI KENANGAN', 'Jl. Merdeka No. 10', 'Tanggal: 09/12/2026 17:24',
    'Es kopi susu 32.000', 'Sub total 32.000', 'PPN 3.200', 'TOTAL BAYAR Rp35.200,00',
    'Tunai 100.000', 'Kembalian 64.800',
  ].join('\n')
  expect(readReceiptDraft(receipt, categories)).toEqual({
    amount: 35200, date: '2026-12-09', merchant: 'KOPI KENANGAN', categoryId: 'default-food',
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

test.each([
  'SUBTOTAL 25.000\nTUNAI 100.000\nKEMBALI 75.000',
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
