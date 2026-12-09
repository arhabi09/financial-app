import { Capacitor, registerPlugin } from '@capacitor/core'
import { Camera, ImagePlus, ScanLine } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { getCategoryName } from '@/data/categoryName'
import type { Category } from '@/data/types'
import { formatDate } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import { readReceiptDraft, type ReceiptDraft } from './receiptDraft'

type Source = 'camera' | 'gallery'
type ScanResult = { text: string } | { cancelled: true }
const scanner = registerPlugin<{ scan(options: { source: Source }): Promise<ScanResult> }>('ReceiptScanner')

export function ReceiptCapture({ categories, onApply }: {
  categories: Category[]
  onApply(draft: ReceiptDraft): void
}) {
  const { t, i18n } = useTranslation()
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const busy = useRef(false)
  const [scanning, setScanning] = useState(false)
  const [draft, setDraft] = useState<ReceiptDraft | null>(null)
  const [problem, setProblem] = useState('')
  const [applied, setApplied] = useState(false)
  const native = Capacitor.getPlatform() === 'android'

  async function scan(read: () => Promise<string | null>) {
    if (busy.current) return
    busy.current = true
    setScanning(true)
    setProblem('')
    try {
      const text = await read()
      if (text === null) return
      setApplied(false)
      const result = readReceiptDraft(text, categories)
      if (Object.keys(result).length) setDraft(result)
      else {
        setDraft(null)
        setProblem('receipt.unreadable')
      }
    } catch (error) {
      setDraft(null)
      setApplied(false)
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
      if (code === 'CAMERA_UNAVAILABLE' || code === 'NO_CAMERA') setProblem('receipt.cameraUnavailable')
      else if (code === 'IMAGE_TOO_LARGE' || code === 'FILE_TOO_LARGE' || code === 'file-too-large') setProblem('receipt.fileTooLarge')
      else if (code === 'unsupported-format') setProblem('receipt.fileFormat')
      else setProblem('receipt.unreadable')
    } finally {
      setScanning(false)
      busy.current = false
    }
  }

  function pick(source: Source) {
    if (native) {
      void scan(async () => {
        const result = await scanner.scan({ source })
        return 'cancelled' in result ? null : result.text
      })
      return
    }
    const input = source === 'camera' ? camera.current : gallery.current
    input?.click()
  }

  function fileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    void scan(async () => (await import('./receiptOcr')).recognizeReceipt(file))
  }

  const category = categories.find(entry => entry.id === draft?.categoryId && !entry.archived && entry.type === 'expense')
  const language = i18n.language === 'en' ? 'en' : 'id'
  return <section className="space-y-3 rounded-2xl border bg-card p-4" aria-label={t('receipt.title')} aria-busy={scanning}>
    <h2 className="flex items-center gap-2 text-sm font-bold">
      <ScanLine size={19} className="text-primary-ink" aria-hidden="true" />
      {t('receipt.title')}
    </h2>
    <div className="grid grid-cols-2 gap-2">
      <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" disabled={scanning} onClick={() => pick('camera')}>
        <Camera aria-hidden="true" />{t('receipt.camera')}
      </Button>
      <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" disabled={scanning} onClick={() => pick('gallery')}>
        <ImagePlus aria-hidden="true" />{t('receipt.gallery')}
      </Button>
    </div>
    {!native && <>
      <input hidden ref={camera} type="file" accept="image/*" capture="environment" onChange={fileSelected} data-testid="receipt-camera" />
      <input hidden ref={gallery} type="file" accept="image/*" onChange={fileSelected} data-testid="receipt-gallery" />
    </>}
    {scanning && <p role="status" className="text-sm text-muted-foreground">{t('receipt.reading')}</p>}
    {problem && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{t(problem)}</p>}
    {applied && !scanning && <p role="status" className="text-sm text-income-ink">{t('receipt.applied')}</p>}
    {draft && !scanning && <div className="space-y-3 rounded-xl bg-muted p-3">
      <dl className="space-y-1.5 text-sm">
        {draft.merchant && <div className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-muted-foreground">{t('receipt.merchant')}</dt><dd className="wrap-anywhere font-semibold">{draft.merchant}</dd>
        </div>}
        <div className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-muted-foreground">{t('transactions.amount')}</dt>
          <dd className="font-semibold tabular-nums">{draft.amount === undefined ? t('receipt.notDetected') : formatRupiah(draft.amount)}</dd>
        </div>
        {draft.date && <div className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-muted-foreground">{t('transactions.date')}</dt><dd>{formatDate(draft.date, language, 'short')}</dd>
        </div>}
        <div className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-muted-foreground">{t('receipt.suggestedCategory')}</dt>
          <dd className="wrap-anywhere text-primary-ink">{category ? getCategoryName(category, t) : t('receipt.notDetected')}</dd>
        </div>
      </dl>
      <Button type="button" className="h-11 w-full" onClick={() => {
        onApply({ ...draft, categoryId: category?.id })
        setDraft(null)
        setApplied(true)
      }}>{t('receipt.apply')}</Button>
    </div>}
  </section>
}
