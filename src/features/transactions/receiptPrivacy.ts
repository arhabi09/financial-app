import { registerPlugin } from '@capacitor/core'
import type { ReceiptAiField } from './receiptAi'
import type { ReceiptDraft } from './receiptDraft'

const paymentProof = /\b(?:bukti\s+(?:transfer|pembayaran|bayar|transaksi|qris)|transfer\s+(?:berhasil|sukses|gagal|pending|antar\s?bank)|(?:jumlah|nominal)\s+transfer|transfer amount|m-transfer|payment\s+(?:receipt|proof|successful)|(?:status\s+(?:transaksi|pembayaran)|(?:pembayaran|transaksi)\s+(?:berhasil|sukses)|merchant tujuan|(?:customer|merchant) pan|sumber dana|bank tujuan))\b/i
const retailHeading = /^(?:struk(?:\s+(?:belanja|pembelian|penjualan))?|nota\s+(?:belanja|pembelian|penjualan)|sales receipt)\b/i
const totals = /^(?:sub\s?total|grand total|total|jumlah (?:bayar|belanja|pembelian))\b/i
const itemTable = /\b(?:qty|kuantitas|jumlah item|total items?)\b/i
const quantityWithPrice = /(?:^|\s)\d{1,3}\s*[x×]\s*(?:rp\.?\s*)?\d/i

export function receiptAiFields(text: string, draft: ReceiptDraft): ReceiptAiField[] {
  if (draft.needsTransactionType || draft.unconfirmedPayment) return []
  const normalized = text.normalize('NFKC')
  if (paymentProof.test(normalized)) return []
  const lines = normalized.split(/\r?\n/).map(line => line.trim())
  const pricedGoods = lines.some(line => quantityWithPrice.test(line))
  const hasRetailHeading = lines.some(line => retailHeading.test(line))
  const hasItemTable = lines.some(line => itemTable.test(line))
  const hasSubtotal = lines.some(line => /^sub\s?total\b/i.test(line))
  const hasItems = Boolean(draft.items?.length)
  const identifiesReceipt = (hasRetailHeading && lines.some(line => totals.test(line))) ||
    (hasSubtotal && (pricedGoods || hasItems || hasItemTable)) ||
    (hasItemTable && pricedGoods && lines.some(line => totals.test(line)))
  if (!identifiesReceipt) return []
  const fields: ReceiptAiField[] = []
  if (draft.amount === undefined) fields.push('amountIdr')
  if (!draft.merchant) fields.push('merchant')
  if (!hasItems && (pricedGoods || hasItemTable)) fields.push('items')
  return fields
}

const settings = registerPlugin<{
  read(options: { uid: string }): Promise<{ value: string }>
  save(options: { uid: string; value: string }): Promise<void>
}>('ReceiptPrivacySettings')

export function parseReceiptPrivateWords(value: string): string[] {
  return [...new Set(value.split(/\r?\n/).map(word => word.trim()).filter(Boolean))]
}

export async function readReceiptPrivateWords(uid: string): Promise<string[]> {
  const { value } = await settings.read({ uid })
  return parseReceiptPrivateWords(value)
}

export function saveReceiptPrivateWords(uid: string, value: string): Promise<void> {
  return settings.save({ uid, value: parseReceiptPrivateWords(value).join('\n') })
}
