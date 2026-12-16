import { geminiToken } from './geminiAuth'
import { geminiVoice, readVoiceDraft } from './voiceNative'
import { GeminiVoice } from './GeminiVoice'
import { Capacitor } from '@capacitor/core'
import { Keyboard, Mic } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { parseNatural } from './natural'
import { quickNative } from './quickNative'
import type { TransactionData } from './useTransactionData'

const messages: Record<string, string> = {
  DENIED: 'quick.denied',
  LANGUAGE: 'quick.language',
  BUSY: 'quick.busy',
  SILENCE: 'quick.silence',
  SYSTEM_UNAVAILABLE: 'quick.systemMissing',
}

export function NaturalInput({
  data,
  beginInput,
  apply,
  onTextChange,
  title,
}: {
  beginInput(): () => boolean
  data: TransactionData
  apply(draft: ReturnType<typeof parseNatural>): void
  onTextChange?(value: string): void
  title?: string
}) {
  const { t } = useTranslation()
  const android = Capacitor.getPlatform() === 'android'
  const ai = android && Capacitor.isPluginAvailable('GeminiVoice')
  const timer = useRef<number | undefined>(undefined)
  const processed = useRef<string | null>(null)
  const pending = useRef<(() => boolean) | null>(null)
  function resetTextRequest() {
    window.clearTimeout(timer.current)
    pending.current = null
    setStatus('')
  }
  useEffect(() => () => {
    window.clearTimeout(timer.current)
    pending.current = null
  }, [])
  const [text, updateText] = useState('')
  function setText(value: string) {
    updateText(value)
    onTextChange?.(value)
  }
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState('')
  const [failure, setFailure] = useState('')
  const [stage, setStage] = useState<'idle' | 'starting' | 'listening' | 'finishing' | 'system'>('idle')
  const input = useRef<HTMLInputElement>(null)
  const active = useRef<'local' | 'system' | null>(null)
  const recording = stage !== 'idle'
  useEffect(() => {
    if (!android) return
    const listener = quickNative
      .addListener('ready', () => {
        if (active.current === 'local') setStage((current) => (current === 'starting' ? 'listening' : current))
      })
      .catch(() => null)
    return () => {
      void listener.then((handle) => handle?.remove()).catch(() => {})
      if (active.current === 'local') void quickNative.stop({ cancel: true }).catch(() => {})
      active.current = null
    }
  }, [android])

  async function listen(system = false) {
    if (active.current) return
    resetTextRequest()
    const current = beginInput()
    active.current = system ? 'system' : 'local'
    input.current?.blur()
    setOpen(true)
    setStatus('')
    setStage(system ? 'system' : 'starting')
    try {
      const result = await (system ? quickNative.systemVoice() : quickNative.listen())
      if (active.current && current() && result.text?.trim()) {
        const spoken = result.text.trim().slice(0, 500)
        setText(spoken)
        applyLocal(spoken)
        setFailure('')
      }
    } catch (e) {
      if (active.current)
        setFailure(typeof e === 'object' && e && 'code' in e ? String(e.code) : 'LOCAL_UNAVAILABLE')
    } finally {
      active.current = null
      setStage('idle')
    }
  }
  function fill(draft: ReturnType<typeof parseNatural>, fallback = false) {
    apply(draft)
    const message = t(draft.ambiguous ? 'quick.ambiguous' : draft.missing ? 'transactions.chooseWallet' : 'quick.review')
    setStatus(fallback ? t('quick.localFallback') + ' ' + message : message)
  }

  function applyLocal(value: string, fallback = false) {
    try {
      fill(parseNatural(value, data), fallback)
    } catch (e) {
      setStatus(t(e instanceof Error && e.message === 'date' ? 'quick.date' : 'quick.amount'))
    }
  }

  function schedule(value: string, immediate = false) {
    if (immediate && processed.current === value) return
    processed.current = null
    resetTextRequest()
    const current = beginInput()
    if (!value.trim()) return
    pending.current = current
    async function run() {
      if (!current() || pending.current !== current) return
      processed.current = value
      if (!ai) return applyLocal(value)
      setStatus(t('voice.sending'))
      try {
        const idToken = await geminiToken()
        if (pending.current !== current || !current()) return
        const { json } = await geminiVoice.parseText({ text: value.trim(), idToken })
        if (pending.current !== current || !current()) return
        const { draft } = readVoiceDraft(json, data)
        fill(draft)
      } catch {
        if (pending.current === current && current()) {
          processed.current = null
          applyLocal(value, true)
        }
      } finally {
        if (pending.current === current) {
          pending.current = null
          if (!current()) setStatus('')
        }
      }
    }
    if (immediate) void run()
    else timer.current = window.setTimeout(run, ai ? 2000 : 350)
  }

  function stop(cancel: boolean) {
    if (cancel) active.current = null
    setStage('finishing')
    void quickNative.stop({ cancel }).catch(() => setFailure('LOCAL_UNAVAILABLE'))
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1">
        {title && <h2 className="mr-auto text-lg font-bold tracking-tight">{title}</h2>}
        <Button
          type="button"
          variant="ghost"
          className="h-11 px-2 text-primary-ink"
          disabled={recording}
          onClick={() => {
            setOpen(true)
            requestAnimationFrame(() => input.current?.focus())
          }}
        >
          <Keyboard />
          {title ? t('quick.shortType') : t('quick.type')}
        </Button>
        {android && !ai && !recording && (
          <Button
            type="button"
            variant="ghost"
            className="ml-auto h-11 rounded-full bg-primary-soft text-primary-ink"
            onClick={() => void listen()}
          >
            <Mic />
            {t('quick.speak')}
          </Button>
        )}
        {ai && (
          <GeminiVoice data={data} onStart={() => {
            resetTextRequest()
            beginInput()
            input.current?.blur()
          }} accept={({ text, draft }) => {
            setOpen(true)
            setFailure('')
            processed.current = text
            setText(text)
            fill(draft)
          }} />
        )}
      </div>
      {ai && <p className="text-xs text-muted-foreground">{t('quick.autoAi')}</p>}
      {(!title || open) && (
        <div className="space-y-2">
          {recording ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-primary-soft p-2 text-sm">
              <span role="status" className="mr-auto flex items-center gap-2 px-1">
                <span className="size-2 animate-pulse rounded-full bg-primary" />
                {t('quick.' + stage)}
              </span>
              {stage === 'listening' && (
                <Button type="button" onClick={() => stop(false)}>
                  {t('quick.finish')}
                </Button>
              )}
              {stage !== 'system' && (
                <Button type="button" variant="ghost" onClick={() => stop(true)}>
                  {t('common.cancel')}
                </Button>
              )}
            </div>
          ) : (
            <>
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  input.current?.blur()
                  schedule(text, true)
                }}
              >
                <Input
                  ref={input}
                  aria-label={t('quick.type')}
                  className="h-12 min-w-0 rounded-xl bg-card"
                  enterKeyHint="done"
                  autoComplete="off"
                  placeholder="Makan 25rb pakai GoPay"
                  value={text}
                  maxLength={500}
                  onChange={(e) => {
                    setText(e.target.value)
                    schedule(e.target.value)
                    setFailure('')
                  }}
                />
              </form>
              {failure && (
                <div className="space-y-2 rounded-xl bg-muted p-3 text-sm">
                  <p role="alert">{t(messages[failure] ?? 'quick.noVoice')}</p>
                  {failure === 'DENIED' && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        void quickNative.microphoneSettings().catch(() => setStatus(t('quick.settingsPath')))
                      }
                    >
                      {t('quick.settings')}
                    </Button>
                  )}
                  {failure !== 'SYSTEM_UNAVAILABLE' && (
                    <>
                      <p className="text-xs text-muted-foreground">{t('quick.systemPrivacy')}</p>
                      <Button type="button" variant="outline" onClick={() => void listen(true)}>
                        <Mic />
                        {t('quick.systemVoice')}
                      </Button>
                    </>
                  )}
                </div>
              )}
            </>
          )}
          {status && (
            <p role="status" className="text-sm text-primary-ink">
              {status}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
