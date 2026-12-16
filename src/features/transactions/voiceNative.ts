import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { parseNatural } from './natural'
import type { TransactionData } from './useTransactionData'

interface Session { id: string }
export const geminiVoice = registerPlugin<{
  parseText(options: { text: string; idToken: string }): Promise<{ json: string }>
  record(session: Session): Promise<void>
  finishRecording(session: Session): Promise<void>
  send(session: Session & { idToken: string }): Promise<{ json: string }>
  cancel(session: Session): Promise<void>
  addListener(event: 'level', listener: (value: Session & { level: number; elapsed: number }) => void): Promise<PluginListenerHandle>
}>('GeminiVoice')

export function readVoiceDraft(json: string, data: TransactionData) {
  if (json.length > 4096) throw Error('response')
  const result = JSON.parse(json)
  if (typeof result?.text !== 'string' || result.text.length > 500 || /[\p{Cc}\p{Cf}]/u.test(result.text)) throw Error('text')
  const text = result.text.trim()
  const draft = parseNatural(text, data)
  if (draft.amount !== result.amountIdr) throw Error('amount')
  return { text, draft }
}
