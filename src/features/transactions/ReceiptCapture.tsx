import { geminiToken } from './geminiAuth'
import { Capacitor } from '@capacitor/core'
import { Camera, ImagePlus, ScanLine } from 'lucide-react'
import { useEffectEvent, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { Category, Transaction, TransactionType, Wallet } from '@/data/types'
import { formatRupiah } from '@/lib/money'
import { readReceiptDraft, type ReceiptDraft } from './receiptDraft'
import { suggestFromHistory, walletForPayment } from './receiptHistory'
import { readReceiptAiSuggestion } from './receiptAi'
import { receiptAiFields, readReceiptPrivateWords } from './receiptPrivacy'
import { receiptScanner, type ReceiptScanResult, type ReceiptSource } from './receiptScanner'

function discardReview(reviewId: string) {
  void receiptScanner.discard({ reviewId }).catch(() => {})
}

export function ReceiptCapture({ beginInput, onAmount, autoScan, uid, categories, wallets, transactions, onApply }: {
  beginInput(): () => boolean
  onAmount(value: number): void
  autoScan?: boolean
  uid: string
  categories: Category[]
  wallets: Wallet[]
  transactions: Transaction[]
  onApply(draft: ReceiptDraft & { walletId?: string }, type: TransactionType): void
}) {
  const { t } = useTranslation()
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const busy = useRef(false)
  const [scanning, setScanning] = useState(false)
  const [draft, setDraft] = useState<ReceiptDraft | null>(null)
  const [problem, setProblem] = useState('')
  const [applied, setApplied] = useState(false)
  const [scannedText, setScannedText] = useState('')
  const [copied, setCopied] = useState(false)
  const native = Capacitor.getPlatform() === 'android'

  const active = useRef(true)
  const reviewId = useRef<string | undefined>(undefined)
  const ai = native && Capacitor.isPluginAvailable('GeminiVoice')
  const [aiStatus, setAiStatus] = useState('')
  const [readingAi, setReadingAi] = useState(false)
  const generation = useRef(0)

  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
      generation.current = 0
      if (reviewId.current) discardReview(reviewId.current)
      reviewId.current = undefined
    }
  }, [])

  function releaseReview() {
    if (reviewId.current) discardReview(reviewId.current)
    reviewId.current = undefined
  }

  function applyReceipt(result: ReceiptDraft, type: TransactionType = 'expense') {
    const history = result.needsTransactionType ? {} :
      suggestFromHistory(result.merchant, { transactions, categories, wallets })
    const categoryId = history.categoryId ?? result.categoryId
    const walletId = walletForPayment(result.payment, wallets) ?? history.walletId
    onApply({
      ...result,
      categoryId: categories.find(c => c.id === categoryId && !c.archived && c.type === type)?.id,
      walletId: wallets.find(w => w.id === walletId && !w.archived)?.id,
    }, type)
    setApplied(true)
  }

  async function scan(read: () => Promise<ReceiptScanResult>) {
    if (busy.current) return
    const current = beginInput()
    const version = ++generation.current
    const valid = () => active.current && version === generation.current && current()
    busy.current = true
    setScanning(true)
    setReadingAi(false)
    setProblem('')
    setAiStatus('')
    releaseReview()
    try {
      const scanResult = await read()
      if ('cancelled' in scanResult) return
      const { text, reviewId: id } = scanResult
      if (!valid()) {
        if (id) discardReview(id)
        return
      }
      reviewId.current = id
      setScannedText(text.trim())
      setCopied(false)
      setApplied(false)
      setDraft(null)
      let result = readReceiptDraft(text, categories)
      if (result.unconfirmedPayment) {
        setProblem('receipt.unconfirmed')
        return
      }
      const fields = ai && uid ? receiptAiFields(text, result) : []
      if (fields.length) {
        try {
          if (!id) throw Error('redaction')
          const privateWords = await readReceiptPrivateWords(uid)
          if (!valid()) return
          const { previewId } = await receiptScanner.redact({ reviewId: id, privateWords })
          if (!valid()) return
          if (!previewId) throw Error('redaction')
          setReadingAi(true)
          busy.current = false
          const idToken = await geminiToken()
          if (!valid()) return
          const { json } = await receiptScanner.analyze({ idToken, reviewId: id, previewId, fields })
          if (!valid()) return
          const patch = readReceiptAiSuggestion(json, fields)
          result = { ...result, ...patch }
          setAiStatus(Object.keys(patch).length ? 'aiUpdated' : 'aiEmpty')
        } catch (error) {
          if (!valid()) return
          const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
          setAiStatus(code === 'AI_QUOTA' ? 'aiQuota' : code === 'AI_AUTH' ? 'aiAuth'
            : error instanceof Error && error.message === 'redaction' ? 'unavailable' : 'aiError')
        }
      }
      if (!Object.keys(result).length) {
        setProblem('receipt.unreadable')
        return
      }
      setDraft(result)
      if (!result.needsTransactionType) applyReceipt(result)
    } catch (error) {
      if (!valid()) return
      releaseReview()
      setDraft(null)
      setApplied(false)
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
      if (code === 'CAMERA_UNAVAILABLE' || code === 'NO_CAMERA') setProblem('receipt.cameraUnavailable')
      else if (code === 'IMAGE_TOO_LARGE' || code === 'FILE_TOO_LARGE' || code === 'file-too-large') setProblem('receipt.fileTooLarge')
      else if (code === 'unsupported-format') setProblem('receipt.fileFormat')
      else setProblem('receipt.unreadable')
    } finally {
      if (active.current && generation.current === version) {
        releaseReview()
        setScanning(false)
        setReadingAi(false)
        busy.current = false
      }
    }
  }

  function pick(source: ReceiptSource) {
    if (native) {
      void scan(() => receiptScanner.scan({ source, preparePrivacy: ai && Boolean(uid) }))
      return
    }
    const input = source === 'camera' ? camera.current : gallery.current
    input?.click()
  }

  const startCamera = useEffectEvent(() => pick('camera'))
  useEffect(() => {
    if (!autoScan || !native) return
    const timer = setTimeout(startCamera, 0)
    return () => clearTimeout(timer)
  }, [autoScan, native])

  function fileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    void scan(async () => ({ text: await (await import('./receiptOcr')).recognizeReceipt(file) }))
  }

  return <section className="space-y-3 rounded-2xl border bg-card p-4" aria-label={t('receipt.title')} aria-busy={scanning}>
    <h2 className="flex items-center gap-2 text-sm font-bold">
      <ScanLine size={19} className="text-primary-ink" aria-hidden="true" />
      {t('receipt.title')}
    </h2>
    {ai && <p className="text-xs text-muted-foreground">{t('receipt.privacy.auto')}</p>}
    <div className="grid grid-cols-2 gap-2">
      <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" disabled={scanning && !readingAi} onClick={() => pick('camera')}>
        <Camera aria-hidden="true" />{t('receipt.camera')}
      </Button>
      <Button type="button" variant="outline" className="h-auto min-h-11 whitespace-normal" disabled={scanning && !readingAi} onClick={() => pick('gallery')}>
        <ImagePlus aria-hidden="true" />{t('receipt.gallery')}
      </Button>
    </div>
    {!native && <>
      <input hidden ref={camera} type="file" accept="image/*" capture="environment" onChange={fileSelected} data-testid="receipt-camera" />
      <input hidden ref={gallery} type="file" accept="image/*" onChange={fileSelected} data-testid="receipt-gallery" />
    </>}
    {scanning && <p role="status" className="text-sm text-muted-foreground">{t(readingAi ? 'receipt.privacy.sending' : 'receipt.reading')}</p>}
    {problem && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{t(problem)}</p>}
    {aiStatus && <p role="status" className="text-sm text-muted-foreground">{t('receipt.privacy.' + aiStatus)}</p>}
    {applied && !aiStatus && !scanning && <p role="status" className="text-sm text-income-ink">{t('receipt.applied')}</p>}
    {draft?.needsTransactionType && !scanning && <label className="block space-y-1 text-sm font-semibold">
      <span>{t('receipt.chooseType')}</span>
      <select defaultValue="" onChange={event => {
        beginInput()
        applyReceipt(draft, event.target.value as TransactionType)
        setDraft(null)
      }} className="h-11 w-full rounded-xl border bg-card px-3 text-base">
        <option value="" disabled hidden>{t('receipt.chooseTypeOption')}</option>
        <option value="expense">{t('transactions.types.expense')}</option>
        <option value="income">{t('transactions.types.income')}</option>
        <option value="transfer">{t('transactions.types.transfer')}</option>
      </select>
    </label>}
    {draft && !draft.needsTransactionType && !draft.amount && !scanning && !!draft.amountCandidates?.length &&
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">{t('receipt.pickAmount')}</legend>
        <div className="flex flex-wrap gap-2">
          {draft.amountCandidates.map(value => <Button key={value} type="button" variant="outline"
            className="h-11 tabular-nums" aria-label={t('receipt.pickAmountOption', { amount: formatRupiah(value) })}
            onClick={() => {
              beginInput()
              onAmount(value)
              setDraft(null)
            }}>{formatRupiah(value)}</Button>)}
        </div>
      </fieldset>}
    {scannedText && !scanning && <details className="text-sm">
      <summary className="cursor-pointer py-2 text-muted-foreground">{t('receipt.showText')}</summary>
      <pre className="max-h-64 overflow-auto rounded-xl bg-muted p-3 font-mono text-xs whitespace-pre-wrap">{scannedText}</pre>
      <Button type="button" variant="outline" className="mt-2 h-11" onClick={() => {
        void navigator.clipboard?.writeText(scannedText).then(() => setCopied(true), () => {})
      }}>{t(copied ? 'receipt.textCopied' : 'receipt.copyText')}</Button>
    </details>}
  </section>
}
