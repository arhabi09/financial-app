import type { ReceiptDraft } from './receiptDraft'

export type ReceiptAiField = 'amountIdr' | 'merchant' | 'items'

function receiptLabel(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string' || /[\p{Cc}\p{Cf}]/u.test(value)) return
  const label = value.trim().replace(/\s+/g, ' ')
  if (label && label.length <= max) return label
}

export function readReceiptAiSuggestion(json: string, fields: ReceiptAiField[]): ReceiptDraft {
  if (json.length > 16384) throw new Error('Receipt AI response exceeds its size limit.')
  const result: unknown = JSON.parse(json)
  if (!result || Array.isArray(result) || typeof result !== 'object') throw new Error('Invalid receipt AI response.')
  const response = result as Record<string, unknown>
  const patch: ReceiptDraft = {}

  const amount = response.amountIdr
  if (fields.includes('amountIdr') && typeof amount === 'number' &&
    Number.isSafeInteger(amount) && amount > 0) {
    patch.amount = amount
  }
  if (fields.includes('merchant')) {
    const merchant = receiptLabel(response.merchant, 64)
    if (merchant) patch.merchant = merchant
  }
  if (fields.includes('items') && Array.isArray(response.items)) {
    const seen = new Set<string>()
    const items = response.items.slice(0, 20).flatMap(value => {
      const label = receiptLabel(value, 100)
      const key = label?.toLowerCase()
      if (!label || !key || seen.has(key)) return []
      seen.add(key)
      return [label]
    })
    if (items.length) patch.items = items
  }
  return patch
}
