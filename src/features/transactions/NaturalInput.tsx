import { Capacitor } from '@capacitor/core'
import { Keyboard, Mic } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { parseNatural } from './natural'
import { quickNative } from './quickNative'
import type { TransactionData } from './useTransactionData'

export function NaturalInput({
  data,
  apply,
}: {
  data: TransactionData
  apply(draft: ReturnType<typeof parseNatural>): void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [listening, setListening] = useState(false)
  const active = useRef(false)
  useEffect(
    () => () => {
      if (active.current) void quickNative.stop({ cancel: true })
      active.current = false
    },
    [],
  )
  async function listen() {
    if (active.current) return
    active.current = true
    setOpen(true)
    setListening(true)
    setError('')
    try {
      const result = await quickNative.listen()
      if (active.current && result.text) setText(result.text)
    } catch {
      if (active.current) setError(t('quick.noVoice'))
    } finally {
      active.current = false
      setListening(false)
    }
  }
  return (
    <div className="space-y-2 rounded-2xl border bg-card p-2">
      <div className="flex items-center justify-between gap-1">
        <Button variant="ghost" aria-expanded={open} disabled={listening} onClick={() => setOpen(!open)}>
          <Keyboard />
          {t('quick.type')}
        </Button>
        {Capacitor.getPlatform() === 'android' && !listening && (
          <Button variant="outline" onClick={listen}>
            <Mic />
            {t('quick.speak')}
          </Button>
        )}
      </div>
      {open && (
        <div className="space-y-2 p-1">
          <Input
            aria-label={t('quick.type')}
            placeholder="makan siang 25rb pake gopay"
            value={text}
            maxLength={500}
            onChange={(e) => {
              setText(e.target.value)
              setError('')
            }}
            disabled={listening}
          />
          {listening ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span role="status">{t('quick.listening')}</span>
              <Button onClick={() => quickNative.stop({ cancel: false })}>{t('quick.finish')}</Button>
              <Button
                variant="ghost"
                onClick={() => {
                  active.current = false
                  void quickNative.stop({ cancel: true })
                }}
              >
                {t('common.cancel')}
              </Button>
            </div>
          ) : (
            <Button
              disabled={!text.trim()}
              variant="secondary"
              onClick={() => {
                try {
                  const draft = parseNatural(text, data)
                  apply(draft)
                  setError(draft.ambiguous ? t('quick.ambiguous') : t('quick.review'))
                } catch (e) {
                  setError(t(e instanceof Error && e.message === 'date' ? 'quick.date' : 'quick.amount'))
                }
              }}
            >
              {t('quick.apply')}
            </Button>
          )}
          {error && (
            <p role="status" className="text-sm text-primary-ink">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
