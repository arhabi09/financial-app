import { ArrowDownLeft, ArrowLeft, ArrowRightLeft, ArrowUpRight, Check, CircleAlert, FileSpreadsheet, Info, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { getCategoryName } from '@/data/categoryName'
import { useStore } from '@/data/StoreProvider'
import { TransactionLoadState } from '@/features/transactions/TransactionLoadState'
import { useTransactionData, type TransactionData } from '@/features/transactions/useTransactionData'
import { formatDate } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import { BankImport } from './BankImport'
import { ImportError, parseFamfinaRows, planFamfinaImport } from './famfinaImport'

type ParsedRows = ReturnType<typeof parseFamfinaRows>
type Preview = Awaited<ReturnType<typeof planFamfinaImport>>

const maxFileBytes = 2 * 1024 * 1024
const activity = {
  income: { Icon: ArrowDownLeft, colors: 'bg-income-soft text-income-ink', sign: '+' },
  expense: { Icon: ArrowUpRight, colors: 'bg-lavender-soft text-lavender-ink', sign: '−' },
  transfer: { Icon: ArrowRightLeft, colors: 'bg-primary-soft text-primary-ink', sign: '' },
}

export function ImportTransactionsPage() {
  const { t } = useTranslation()
  const [bank,setBank] = useState(false)
  const [busy,setBusy] = useState(false)
  const { data, failed, retry } = useTransactionData()

  return <section className="mx-auto flex min-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] max-w-xl flex-col gap-4 px-5 py-4 md:min-h-[min(46rem,calc(100dvh-4rem))]">
    <div><Link to="/more" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft size={18} aria-hidden="true" />{t('page.more')}
    </Link></div>
    <header className="space-y-1">
      <h1 className="text-[1.875rem] leading-tight font-bold tracking-tight">{t('import.preview')}</h1>
      <p className="text-sm text-muted-foreground">{t('import.previewHint')}</p>
    </header>
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
      {[false,true].map(value=><button key={String(value)} disabled={busy} aria-pressed={bank===value}
        className="min-h-11 rounded-lg text-sm font-semibold aria-pressed:bg-card aria-pressed:text-primary-ink"
        onClick={()=>setBank(value)}>{t(value?'bank.title':'bank.famfina')}</button>)}
    </div>
    {data && !failed ? bank ? <BankImport data={data} busy={setBusy}/> : <ImportForm data={data} busy={setBusy}/> : <TransactionLoadState failed={failed} retry={retry} />}
  </section>
}

function ImportForm({ data: { wallets, categories, items, revision, pendingIds },busy }: { data: TransactionData; busy(value:boolean):void }) {
  const { t, i18n } = useTranslation()
  const store = useStore()
  const fileInput = useRef<HTMLInputElement>(null)
  const importing = useRef(false)
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState<ParsedRows | null>(null)
  const [reading, setReading] = useState(false)
  const [pending, setPending] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<ImportError | null>(null)
  const [done, setDone] = useState<number | null>(null)
  const source = useMemo(() => ({ wallets, categories, items }), [wallets, categories, items])
  const [result, setResult] = useState<{ rows: ParsedRows; source: typeof source; plan?: Preview; error?: ImportError }>()
  const validated = result?.source === source && result.rows === rows ? result : undefined
  const plan = validated?.plan
  const problem = error ?? validated?.error

  useEffect(() => store.subscribePending(setPending), [store])

  useEffect(() => {
    if (!rows) return
    let active = true
    void planFamfinaImport(rows, source).then(
      plan => { if (active) setResult({ rows, source, plan }) },
      failure => {
        if (active) setResult({ rows, source, error: failure instanceof ImportError ? failure : new ImportError('save') })
      },
    )
    return () => { active = false }
  }, [rows, source])

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file || reading || importing.current) return
    setFileName(file.name)
    setRows(null)
    setError(null)
    setDone(null)
    if (!/\.xlsx$/i.test(file.name)) {
      setError(new ImportError('format'))
      return
    }
    if (file.size > maxFileBytes) {
      setError(new ImportError('size'))
      return
    }

    setReading(true)
    try {
      const { default: readXlsxFile } = await import('read-excel-file/browser')
      setRows(parseFamfinaRows(await readXlsxFile(await file.arrayBuffer())))
    } catch (failure) {
      setError(failure instanceof ImportError ? failure : new ImportError('format'))
    } finally {
      setReading(false)
    }
  }

  async function save() {
    if (!plan?.transactions.length || plan.balanceError || pending || pendingIds.size || importing.current) return
    importing.current = true
    busy(true)
    setSaving(true)
    setError(null)
    try {
      await store.importTransactions(revision, plan)
      setDone(plan.transactions.length)
      setRows(null)
    } catch (failure) {
      setError(new ImportError(failure instanceof Error && failure.message === 'import-stale' ? 'stale' : 'save'))
    } finally {
      busy(false)
      setSaving(false)
      importing.current = false
    }
  }

  const walletMap = new Map([...wallets, ...(plan?.wallets ?? [])].map(wallet => [wallet.id, wallet.name]))
  const categoryMap = new Map([...categories, ...(plan?.categories ?? [])].map(category => [category.id, getCategoryName(category, t)]))
  const blockingValidation = Boolean(problem && !plan)
  const canImport = Boolean(plan?.transactions.length && !plan.balanceError)
  const synced = !pending && !pendingIds.size

  return <>
    {!fileName && <p className="text-sm text-muted-foreground">{t('import.description')}</p>}
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-income-soft text-income-ink">
        <FileSpreadsheet size={19} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 basis-28">
        <p className="break-words text-sm font-semibold">{fileName || t('import.file')}</p>
        {rows && <p className="text-xs text-muted-foreground">{t('import.sourceRows', { count: rows.length })}</p>}
      </div>
      <Input ref={fileInput} id="famfina-file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        hidden disabled={reading || saving} onChange={event => void chooseFile(event)} />
      <Button type="button" variant="ghost" className="h-11 rounded-xl px-2 text-xs font-semibold text-primary-ink"
        disabled={reading || saving} onClick={() => fileInput.current?.click()}>
        {t(fileName ? 'import.replaceFile' : 'import.chooseFile')}<Upload aria-hidden="true" />
      </Button>
    </div>
    {(reading || (rows && !validated)) && <p role="status" className="rounded-xl bg-primary-soft p-3 text-sm text-primary-ink">{t('import.reading')}</p>}
    {(problem || plan?.balanceError) && <section className="space-y-2">
      <h2 className="text-lg font-bold tracking-tight">{t('import.needsAttention')}</h2>
      <div role="alert" className="flex items-start gap-2 rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">
        <CircleAlert size={18} className="shrink-0" aria-hidden="true" />
        <div className="min-w-0 space-y-1 break-words">
          {problem && <p>{t(`import.errors.${problem.message}`, problem.details)}</p>}
          {plan?.balanceError && <p>{t('import.errors.balance', plan.balanceError)}</p>}
          {(blockingValidation || plan?.balanceError) && <p>{t('import.blocked')}</p>}
        </div>
      </div>
    </section>}
    {done !== null && <div className="space-y-2 rounded-2xl bg-income-soft px-4 py-3 text-income-ink">
      <p role="status" className="flex items-center gap-2 font-semibold"><Check size={18} aria-hidden="true" />{t('import.saved', { count: done })}</p>
      <Link to="/transactions" className="inline-flex min-h-11 items-center text-sm font-semibold underline">{t('page.transactions')}</Link>
    </div>}
    {plan && <>
      <div className="flex items-start gap-2 rounded-xl bg-primary-soft p-3 text-sm text-primary-ink">
        <Info size={18} className="shrink-0" aria-hidden="true" />
        <div className="min-w-0 space-y-1 break-words">
          {!plan.balanceError && <p>{t('import.count', { count: plan.transactions.length })}</p>}
          {plan.skipped > 0 && <p>{t('import.skipped', { count: plan.skipped })}</p>}
          {plan.wallets.length > 0 && <p>{t('import.newWallets', { names: plan.wallets.map(wallet => wallet.name).join(', ') })}</p>}
          {plan.categories.length > 0 && <p>{t('import.newCategories', { names: plan.categories.map(category => category.name).join(', ') })}</p>}
          {plan.balanceError && !plan.wallets.length && !plan.categories.length && !plan.skipped && <p>{t('import.previewCount', { count: plan.transactions.length })}</p>}
        </div>
      </div>
      {plan.transactions.length > 0 && <section className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight">{t(canImport ? 'import.ready' : 'page.transactions')}</h2>
        <ul className="divide-y rounded-2xl border bg-card px-3">
          {plan.transactions.map(item => {
            const { Icon, colors, sign } = activity[item.type]
            const type = t(`transactions.types.${item.type}`)
            const category = item.categoryId ? categoryMap.get(item.categoryId) : undefined
            const wallet = [walletMap.get(item.walletId), item.toWalletId && walletMap.get(item.toWalletId)].filter(Boolean).join(' → ')
            return <li key={item.id} className="flex items-start gap-3 py-2.5">
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${colors}`}><Icon size={18} aria-hidden="true" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                  <p className="break-words font-semibold">{item.note || category || type}</p>
                  <p className={`break-words font-medium tabular-nums ${item.type === 'income' ? 'text-income-ink' : ''}`}>{sign}{formatRupiah(item.amount)}</p>
                </div>
                <p className="break-words text-xs text-muted-foreground">
                  {[formatDate(item.date, i18n.language === 'en' ? 'en' : 'id', 'short'), type, wallet, item.note && category].filter(Boolean).join(' · ')}
                </p>
              </div>
            </li>
          })}
        </ul>
      </section>}
      {canImport && !synced && <p role="status" className="text-sm text-muted-foreground">{t('import.pending')}</p>}
      {plan.transactions.length > 0 && <div className="sticky bottom-[env(safe-area-inset-bottom)] z-10 mt-auto bg-background pt-2 pb-3 md:static md:pb-0">
        <Button className="min-h-[3.25rem] w-full rounded-xl font-semibold" disabled={saving || !canImport || !synced}
          onClick={() => void save()}>{t(saving ? 'import.saving' : 'import.saveCount', { count: plan.transactions.length })}<Check aria-hidden="true" /></Button>
      </div>}
    </>}
  </>
}
