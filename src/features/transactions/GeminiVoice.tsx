import { geminiToken } from './geminiAuth'
import { Mic, Square, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { geminiVoice, readVoiceDraft } from './voiceNative'
import { quickNative } from './quickNative'
import type { TransactionData } from './useTransactionData'

const errors: Record<string, string> = {
  DENIED: 'quick.denied',
  BUSY: 'quick.busy',
  SILENCE: 'quick.silence',
  AI_AUTH: 'receipt.privacy.aiAuth',
  AI_APP_CHECK: 'receipt.privacy.aiAppCheck',
  AI_QUOTA: 'voice.quota',
  CANCELLED: 'voice.expired',
  EXPIRED: 'voice.expired',
}

export function GeminiVoice({ data, accept }: {
  data: TransactionData
  accept(result: ReturnType<typeof readVoiceDraft>): void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [stage, setStage] = useState<'idle' | 'starting' | 'listening' | 'finishing' | 'review' | 'sending'>('idle')
  const [meter, setMeter] = useState({ level: 0, elapsed: 0 })
  const [error, setError] = useState('')
  const active = useRef<string | null>(null)
  const sending = useRef(false)

  function clear() {
    const id = active.current
    active.current = null
    sending.current = false
    if (id) void geminiVoice.cancel({ id }).catch(() => {})
  }

  useEffect(() => {
    if (!open) return
    const listener = geminiVoice.addListener('level', value => {
      if (value.id !== active.current) return
      setMeter(value)
      setStage(stage => stage === 'starting' ? 'listening' : stage)
    })
    return () => {
      clear()
      void listener.then(handle => handle.remove()).catch(() => {})
    }
  }, [open])

  useEffect(() => {
    if (stage !== 'review') return
    const expire = () => {
      clear()
      setError('voice.expired')
      setStage('idle')
    }
    const timer = window.setTimeout(expire, 60000)
    function hide() { if (document.hidden) expire() }
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [stage])

  function fail(id: string, reason: unknown) {
    if (active.current !== id) return
    const code = reason && typeof reason === 'object' && 'code' in reason ? String(reason.code) : ''
    clear()
    setStage('idle')
    setError(errors[code] ?? 'voice.failed')
  }

  async function record() {
    clear()
    const id = crypto.randomUUID()
    active.current = id
    setError('')
    setMeter({ level: 0, elapsed: 0 })
    setStage('starting')
    try {
      await geminiVoice.record({ id })
      if (active.current === id) setStage('review')
    } catch (reason) { fail(id, reason) }
  }

  function finish() {
    const id = active.current
    if (!id) return
    setStage('finishing')
    void geminiVoice.finishRecording({ id }).catch(reason => fail(id, reason))
  }

  async function send() {
    const id = active.current
    if (!id || sending.current || stage !== 'review') return
    sending.current = true
    setStage('sending')
    try {
      const idToken = await geminiToken()
      if (active.current !== id) return
      const { json } = await geminiVoice.send({ id, idToken })
      if (active.current !== id) return
      try {
        const result = readVoiceDraft(json, data)
        accept(result)
        setOpen(false)
      } catch {
        setError('voice.uncertain')
      }
      clear()
      setStage('idle')
    } catch (reason) { fail(id, reason) }
  }

  return <Dialog.Root open={open} onOpenChange={next => {
    if (!next) clear()
    setError('')
    setStage('idle')
    setOpen(next)
  }}>
    <Dialog.Trigger asChild>
      <Button type="button" className="h-11 rounded-full px-3"><Mic />Gemini</Button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-black/45" />
      <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[90dvh] max-w-md space-y-4 overflow-y-auto rounded-t-3xl bg-background p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-foreground shadow-xl md:top-1/2 md:bottom-auto md:-translate-y-1/2 md:rounded-3xl">
        <div className="flex items-center justify-between gap-2">
          <Dialog.Title className="text-xl font-bold">{t('voice.title')}</Dialog.Title>
          <Dialog.Close type="button" aria-label={t('ux.close')} className="grid size-11 place-items-center"><X /></Dialog.Close>
        </div>
        <Dialog.Description className="text-sm text-muted-foreground">{t('voice.privacy')}</Dialog.Description>
        <div className="space-y-3 rounded-2xl bg-primary-soft p-4 text-center text-sm font-semibold text-primary-ink">
          <p role="status">{t('voice.' + stage)}</p>
          {stage === 'listening' && <>
            <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-background">
              <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: Math.round(meter.level * 100) + '%' }} />
            </div>
            <p className="tabular-nums">{meter.elapsed} / 20 s</p>
          </>}
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        {error === 'quick.denied' && <Button type="button" variant="outline" onClick={() => void quickNative.microphoneSettings().catch(() => setError('quick.settingsPath'))}>{t('quick.settings')}</Button>}
        {stage === 'idle' && <Button type="button" className="h-12 w-full" onClick={() => void record()}><Mic />{t('voice.record')}</Button>}
        {stage === 'listening' && <Button type="button" className="h-12 w-full" onClick={finish}><Square />{t('quick.finish')}</Button>}
        {stage === 'review' && <>
          <Button type="button" className="h-12 w-full" onClick={() => void send()}>{t('voice.send')}</Button>
          <Button type="button" variant="outline" className="h-11 w-full" onClick={() => void record()}>{t('voice.retry')}</Button>
        </>}
        <Dialog.Close className="min-h-11 w-full text-sm font-medium" type="button">{t('common.cancel')}</Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
