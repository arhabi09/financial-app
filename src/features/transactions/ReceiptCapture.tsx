import { geminiToken } from './geminiAuth'
import { Capacitor } from '@capacitor/core'
import { Camera, ImagePlus, ScanLine } from 'lucide-react'
import { useEffectEvent, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { RupiahInput } from '@/components/ui/rupiah-input'
import { getCategoryName } from '@/data/categoryName'
import type { Category, Transaction, TransactionType, Wallet } from '@/data/types'
import { formatDate } from '@/lib/date'
import { formatRupiah, formatRupiahInput, readWholeRupiah } from '@/lib/money'
import { readReceiptDraft, type ReceiptDraft } from './receiptDraft'
import { suggestFromHistory, walletForPayment } from './receiptHistory'
import { readReceiptAiSuggestion, type ReceiptAiField } from './receiptAi'
import { receiptAiFields, readReceiptPrivateWords } from './receiptPrivacy'
import { ReceiptPrivacyPreview } from './ReceiptPrivacyPreview'
import { receiptScanner, type RedactedReceiptPreview, type ReceiptScanResult, type ReceiptSource } from './receiptScanner'

function discardReview(reviewId: string) {
  void receiptScanner.discard({ reviewId }).catch(() => {})
}

export function ReceiptCapture({ autoScan, uid, categories, wallets, transactions, onApply }: {
  autoScan?: boolean
  uid: string
  categories: Category[]
  wallets: Wallet[]
  transactions: Transaction[]
  onApply(draft: ReceiptDraft & { walletId?: string }, type: TransactionType): void
}) {
  const { t, i18n } = useTranslation()
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const busy = useRef(false)
  const [scanning, setScanning] = useState(false)
  const [draft, setDraft] = useState<ReceiptDraft | null>(null)
  const [problem, setProblem] = useState('')
  const [manualAmount, setManualAmount] = useState('')
  const [transactionType, setTransactionType] = useState<TransactionType | ''>('')
  const [applied, setApplied] = useState(false)
  const [scannedText, setScannedText] = useState('')
  const [copied, setCopied] = useState(false)
  const native = Capacitor.getPlatform() === 'android'

  const active = useRef(true)
  const reviewId = useRef<string | undefined>(undefined)
  const [preview, setPreview] = useState<RedactedReceiptPreview & {
    id: string; fields: ReceiptAiField[]
  }>()
  const [privacyProblem, setPrivacyProblem] = useState(false)
  const [aiStatus, setAiStatus] = useState<'aiUpdated' | 'aiEmpty'>()

  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
      if (reviewId.current) discardReview(reviewId.current)
      reviewId.current = undefined
    }
  }, [])

  function closePreview() {
    if (reviewId.current) discardReview(reviewId.current)
    reviewId.current = undefined
    setPreview(undefined)
  }

  async function scan(read: () => Promise<ReceiptScanResult>) {
    if (busy.current) return
    busy.current = true
    setScanning(true)
    setProblem('')
    setPrivacyProblem(false)
    setAiStatus(undefined)
    closePreview()
    try {
      const scanResult = await read()
      if ('cancelled' in scanResult) return
      const { text, reviewId: id } = scanResult
      if (!active.current) {
        if (id) discardReview(id)
        return
      }
      reviewId.current = id
      setScannedText(text.trim())
      setCopied(false)
      setApplied(false)
      setManualAmount('')
      setTransactionType('')
      const result = readReceiptDraft(text, categories)
      if (result.unconfirmedPayment) {
        setDraft(null)
        setProblem('receipt.unconfirmed')
      } else if (Object.keys(result).length) setDraft(result)
      else {
        setDraft(null)
        setProblem('receipt.unreadable')
      }

      const fields = native && uid ? receiptAiFields(text, result) : []
      if (!fields.length) {
        closePreview()
        return
      }
      if (!id) {
        setPrivacyProblem(true)
        return
      }
      try {
        const privateWords = await readReceiptPrivateWords(uid)
        if (reviewId.current !== id) return
        const redacted = await receiptScanner.redact({ reviewId: id, privateWords })
        if (reviewId.current === id) setPreview({ ...redacted, id, fields })
      } catch {
        if (reviewId.current === id) {
          closePreview()
          setPrivacyProblem(true)
        }
      }
    } catch (error) {
      if (!active.current) return
      closePreview()
      setDraft(null)
      setApplied(false)
      const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined
      if (code === 'CAMERA_UNAVAILABLE' || code === 'NO_CAMERA') setProblem('receipt.cameraUnavailable')
      else if (code === 'IMAGE_TOO_LARGE' || code === 'FILE_TOO_LARGE' || code === 'file-too-large') setProblem('receipt.fileTooLarge')
      else if (code === 'unsupported-format') setProblem('receipt.fileFormat')
      else setProblem('receipt.unreadable')
    } finally {
      if (active.current) setScanning(false)
      busy.current = false
    }
  }

  async function sendToAi(previewId: string) {
    if (!preview || reviewId.current !== preview.id) return
    const { id, fields } = preview
    const idToken = await geminiToken()
    if (reviewId.current !== id) return
    const { json } = await receiptScanner.analyze({ idToken, reviewId: id, previewId, fields })
    if (reviewId.current !== id) return

    const current = draft ?? {}
    const suggestion = readReceiptAiSuggestion(json, fields, current)
    if (Object.keys(suggestion).length) {
      setDraft({ ...current, ...suggestion })
      setProblem('')
      setAiStatus('aiUpdated')
    } else {
      setAiStatus('aiEmpty')
    }
  }

  function pick(source: ReceiptSource) {
    if (native) {
      void scan(() => receiptScanner.scan({ source, preparePrivacy: Boolean(uid) }))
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

  // What the user picked for this merchant before outranks a guess from the receipt text.
  const history = draft && !draft.needsTransactionType
    ? suggestFromHistory(draft.merchant, { transactions, categories, wallets }) : {}
  const suggestedCategory = history.categoryId ?? draft?.categoryId
  const category = categories.find(entry => entry.id === suggestedCategory && !entry.archived && entry.type === 'expense')
  const suggestedWallet = draft && !draft.needsTransactionType
    ? walletForPayment(draft.payment, wallets) ?? history.walletId : undefined
  const wallet = wallets.find(entry => entry.id === suggestedWallet && !entry.archived)
  const amount = readWholeRupiah(manualAmount)
  const invalidAmount = Boolean(manualAmount.trim()) && (!Number.isSafeInteger(amount) || amount <= 0)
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
    {privacyProblem && <p role="status" className="text-sm text-muted-foreground">{t('receipt.privacy.unavailable')}</p>}
    {preview && <ReceiptPrivacyPreview key={preview.id} image={preview.image} previewId={preview.previewId}
      onClose={closePreview} onSend={sendToAi} />}
    {aiStatus && <p role="status" className="text-sm text-muted-foreground">{t('receipt.privacy.' + aiStatus)}</p>}
    {applied && !scanning && <p role="status" className="text-sm text-income-ink">{t('receipt.applied')}</p>}
    {draft && !scanning && <div className="space-y-3 rounded-xl bg-muted p-3">
      <dl className="space-y-1.5 text-sm">
        {draft.merchant && <div className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-muted-foreground">{t('receipt.merchant')}</dt><dd className="wrap-anywhere font-semibold">{draft.merchant}</dd>
        </div>}
        {draft.items && <div className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-muted-foreground">{t('receipt.items')}</dt>
          <dd className="wrap-anywhere text-right">{draft.items.join(', ')}</dd>
        </div>}
        <div className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-muted-foreground">{t('transactions.amount')}</dt>
          <dd className="font-semibold tabular-nums">{draft.amount === undefined ? t('receipt.notDetected') : formatRupiah(draft.amount)}</dd>
        </div>
        {draft.date && <div className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-muted-foreground">{t('transactions.date')}</dt><dd>{formatDate(draft.date, language, 'short')}</dd>
        </div>}
        {draft.fee !== undefined && <div className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-muted-foreground">{t('transactions.fee')}</dt>
          <dd className="tabular-nums">{formatRupiah(draft.fee)}</dd>
        </div>}
        {!draft.needsTransactionType && <div className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-muted-foreground">{t('receipt.suggestedCategory')}</dt>
          <dd className="wrap-anywhere text-primary-ink">{category ? getCategoryName(category, t) : t('receipt.notDetected')}</dd>
        </div>}
        {wallet && <div className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-muted-foreground">{t('receipt.suggestedWallet')}</dt><dd className="wrap-anywhere">{wallet.name}</dd>
        </div>}
      </dl>
      {draft.amount === undefined && Boolean(draft.amountCandidates?.length) && <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">{t('receipt.pickAmount')}</legend>
        <div className="flex flex-wrap gap-2">
          {draft.amountCandidates?.map(value => <Button key={value} type="button"
            variant={amount === value ? 'default' : 'outline'} className="h-11 tabular-nums" aria-pressed={amount === value}
            aria-label={t('receipt.pickAmountOption', { amount: formatRupiah(value) })}
            onClick={() => setManualAmount(formatRupiahInput(value))}>{formatRupiah(value)}</Button>)}
        </div>
      </fieldset>}
      {draft.amount === undefined && <RupiahInput label={t('receipt.manualAmount')} value={manualAmount} onChange={setManualAmount} />}
      {draft.amount === undefined && invalidAmount && <p role="alert" className="text-sm text-destructive">{t('transactions.invalidAmount')}</p>}
      {draft.needsTransactionType && <label className="block space-y-1 text-sm font-semibold">
        <span>{t('receipt.chooseType')}</span>
        <select value={transactionType} onChange={event => setTransactionType(event.target.value as TransactionType | '')}
          className="h-11 w-full rounded-xl border bg-card px-3 text-base">
          <option value="" disabled hidden>{t('receipt.chooseTypeOption')}</option>
          <option value="expense">{t('transactions.types.expense')}</option>
          <option value="income">{t('transactions.types.income')}</option>
          <option value="transfer">{t('transactions.types.transfer')}</option>
        </select>
      </label>}
      <Button type="button" className="h-11 w-full" disabled={(draft.amount === undefined && invalidAmount) || (draft.needsTransactionType && !transactionType)} onClick={() => {
        const type = draft.needsTransactionType ? transactionType : 'expense'
        if (!type) return
        onApply({
          ...draft, categoryId: category?.id, walletId: wallet?.id,
          amount: draft.amount ?? (amount > 0 ? amount : undefined),
        }, type)
        closePreview()
        setAiStatus(undefined)
        setDraft(null)
        setApplied(true)
      }}>{t('receipt.apply')}</Button>
    </div>}
    {scannedText && !scanning && <details className="text-sm">
      <summary className="cursor-pointer py-2 text-muted-foreground">{t('receipt.showText')}</summary>
      <pre className="max-h-64 overflow-auto rounded-xl bg-muted p-3 font-mono text-xs whitespace-pre-wrap">{scannedText}</pre>
      <Button type="button" variant="outline" className="mt-2 h-11" onClick={() => {
        void navigator.clipboard?.writeText(scannedText).then(() => setCopied(true), () => {})
      }}>{t(copied ? 'receipt.textCopied' : 'receipt.copyText')}</Button>
    </details>}
  </section>
}
