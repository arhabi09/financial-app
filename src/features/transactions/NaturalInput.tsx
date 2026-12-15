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
  apply,
  onTextChange,
  title,
}: {
  data: TransactionData
  apply(draft: ReturnType<typeof parseNatural>): void
  onTextChange?(value: string): void
  title?: string
}) {
  const { t } = useTranslation()
  const android = Capacitor.getPlatform() === 'android'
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
    active.current = system ? 'system' : 'local'
    input.current?.blur()
    setOpen(true)
    setStatus('')
    setStage(system ? 'system' : 'starting')
    try {
      const result = await (system ? quickNative.systemVoice() : quickNative.listen())
      if (active.current && result.text?.trim()) {
        setText(result.text.trim().slice(0, 500))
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
  function applyText() {
    if (recording || !text.trim()) return
    try {
      const draft = parseNatural(text, data)
      apply(draft)
      input.current?.blur()
      setStatus(
        t(draft.ambiguous ? 'quick.ambiguous' : draft.missing ? 'transactions.chooseWallet' : 'quick.review'),
      )
    } catch (e) {
      setStatus(t(e instanceof Error && e.message === 'date' ? 'quick.date' : 'quick.amount'))
    }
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
        {android && !recording && (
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
        {android && !recording && Capacitor.isPluginAvailable('GeminiVoice') && (
          <GeminiVoice data={data} accept={({ text, draft }) => {
            setOpen(true)
            setFailure('')
            setText(text)
            apply(draft)
            setStatus(t(draft.ambiguous ? 'quick.ambiguous' : draft.missing ? 'transactions.chooseWallet' : 'quick.review'))
          }} />
        )}
      </div>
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
                  applyText()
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
                    setStatus('')
                    setFailure('')
                  }}
                />
                {text.trim() && (
                  <Button type="submit" className="h-12 rounded-xl">
                    {t('quick.apply')}
                  </Button>
                )}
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
