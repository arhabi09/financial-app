import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { RedactedReceiptPreview } from './receiptScanner'

type Props = RedactedReceiptPreview & {
  onSend?: (previewId: string) => Promise<void>
  onClose: () => void
}

export function ReceiptPrivacyPreview(props: Props) {
  return <ReceiptPrivacyReview key={props.previewId} {...props} />
}

function ReceiptPrivacyReview({ image, previewId, onSend, onClose }: Props) {
  const { t, i18n } = useTranslation('translation', { keyPrefix: 'receipt.privacy' })
  const titleId = useId()
  const viewportId = useId()
  const request = useRef<symbol | null>(null)
  const [zoom, setZoom] = useState(1)
  const [loaded, setLoaded] = useState(false)
  const [sending, setSending] = useState(false)
  const [aiError, setAiError] = useState<'aiAuth' | 'aiQuota' | 'aiAppCheck' | 'aiUnavailable' | 'aiError'>()
  const canSend = Boolean(onSend && previewId)

  useEffect(() => () => { request.current = null }, [])

  function close() {
    request.current = null
    onClose()
  }

  async function send() {
    if (!onSend || !previewId || !loaded || request.current) return
    const pending = Symbol()
    request.current = pending
    setSending(true)
    setAiError(undefined)
    try {
      await onSend(previewId)
      if (request.current === pending) close()
    } catch (error) {
      if (request.current !== pending) return
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
      if (code === 'AI_AUTH') setAiError('aiAuth')
      else if (code === 'AI_QUOTA') setAiError('aiQuota')
      else if (code === 'AI_APP_CHECK') setAiError('aiAppCheck')
      else if (code === 'AI_UNAVAILABLE' || code === 'REVIEW_UNAVAILABLE') setAiError('aiUnavailable')
      else setAiError('aiError')
    } finally {
      if (request.current === pending) {
        request.current = null
        setSending(false)
      }
    }
  }

  return <section aria-labelledby={titleId} className="min-w-0 space-y-3 rounded-2xl border bg-card p-3 sm:p-4">
    <div className="flex items-center justify-between gap-2">
      <h2 id={titleId} className="text-base font-bold">{t('title')}</h2>
      <Button type="button" variant="ghost" className="h-11" onClick={close}>{t('close')}</Button>
    </div>
    <div className="flex flex-wrap items-center gap-1.5">
      <Button type="button" size="icon" variant="outline" className="size-11"
        aria-label={t('zoomOut')} aria-controls={viewportId} disabled={zoom === 1}
        onClick={() => setZoom(current => current - 0.5)}>−</Button>
      <span className="min-w-10 text-center text-sm tabular-nums">
        {new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'percent' }).format(zoom)}
      </span>
      <Button type="button" size="icon" variant="outline" className="size-11"
        aria-label={t('zoomIn')} aria-controls={viewportId} disabled={zoom === 3}
        onClick={() => setZoom(current => current + 0.5)}>+</Button>
    </div>
    <div id={viewportId} className="max-h-[42dvh] overflow-auto rounded-xl bg-muted"
      role="group" aria-label={t('imageAlt')} tabIndex={0}>
      <div style={{ width: `${zoom * 100}%` }}>
        <img src={image} alt={t('imageAlt')} draggable={false}
          onLoad={() => setLoaded(true)} onError={() => setLoaded(false)}
          className="block h-auto w-full select-none" />
      </div>
    </div>
    {sending && <p role="status" className="text-sm text-muted-foreground">{t('sending')}</p>}
    {canSend && <>
      <p className="text-sm text-muted-foreground">{t('consent')}</p>
      {aiError && <p role="alert" className="text-sm text-destructive">{t(aiError)}</p>}
      <Button type="button" className="h-auto min-h-11 w-full whitespace-normal"
        disabled={sending || !loaded} onClick={() => void send()}>{t('send')}</Button>
    </>}
    <Button type="button" variant={canSend ? 'outline' : 'default'} className="h-auto min-h-11 w-full whitespace-normal"
      disabled={sending} onClick={close}>{t('continueLocal')}</Button>
  </section>
}
