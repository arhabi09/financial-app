import { readReceiptAiSuggestion } from './receiptAi'
import { readReceiptDraft } from './receiptDraft'
import { receiptAiFields } from './receiptPrivacy'

const testReceipt = 'STRUK BELANJA\nTOKO KOPI TUKU\nTanggal 09/12/2026\nEs Kopi 2 x 25.000\nSUBTOTAL 50.000\nNILAI PELUNASAN Rp 50.000'

test('an unidentified total label requests only the amount', () => {
  const draft = readReceiptDraft(testReceipt, [])
  expect(draft).toMatchObject({ merchant: expect.stringMatching(/KOPI TUKU/i), items: ['Es Kopi'] })
  expect(draft.amount).toBeUndefined()
  expect(receiptAiFields(testReceipt, draft)).toEqual(['amountIdr'])
})

test('adds a valid suggestion to the choices without replacing local values', () => {
  expect(readReceiptAiSuggestion('{"amountIdr":50000,"merchant":"Other","items":["Other"]}', ['amountIdr'],
    { merchant: 'Tuku', items: ['Kopi'], amountCandidates: [45000] },
  )).toEqual({ amountCandidates: [45000, 50000] })
  expect(readReceiptAiSuggestion('{"amountIdr":50000}', ['amountIdr'], { amount: 45000 })).toEqual({})
})

test('rejects malformed JSON and ignores invalid amounts or unrequested fields', () => {
  expect(() => readReceiptAiSuggestion('oops', ['amountIdr'], {})).toThrow()
  expect(() => readReceiptAiSuggestion('[]', ['amountIdr'], {})).toThrow()
  for (const amountIdr of [null, '50000', 50.5, -100, Number.MAX_SAFE_INTEGER + 1]) {
    expect(readReceiptAiSuggestion(JSON.stringify({ amountIdr, merchant: 'Tuku' }), ['amountIdr'], {})).toEqual({})
  }
  expect(readReceiptAiSuggestion('{"amountIdr":50000}', ['amountIdr'], { amountCandidates: [50000] })).toEqual({})
})

test('accepts only short printable merchant and item labels and ignores duplicates', () => {
  expect(readReceiptAiSuggestion(JSON.stringify({
    merchant: ' Toko Baru ', items: [' Kopi  Susu ', 'kopi susu', '\x00foo', 'Roti', 4, 'x'.repeat(101)],
  }), ['merchant', 'items'], {})).toEqual({ merchant: 'Toko Baru', items: ['Kopi Susu', 'Roti'] })
})
