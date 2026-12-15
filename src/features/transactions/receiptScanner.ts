import { registerPlugin } from '@capacitor/core'
import type { ReceiptAiField } from './receiptAi'

export type ReceiptSource = 'camera' | 'gallery'
export type ReceiptScanResult = { text: string; reviewId?: string } | { cancelled: true }

export type RedactedReceiptPreview = { image: string; previewId?: string }

export const receiptScanner = registerPlugin<{
  scan(options: { source: ReceiptSource; preparePrivacy?: boolean }): Promise<ReceiptScanResult>
  redact(options: { reviewId: string; privateWords: string[] }): Promise<RedactedReceiptPreview>
  analyze(options: { idToken: string; reviewId: string; previewId: string; fields: ReceiptAiField[] }): Promise<{ json: string }>
  discard(options: { reviewId: string }): Promise<void>
}>('ReceiptScanner')
