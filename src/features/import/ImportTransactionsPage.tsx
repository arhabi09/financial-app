import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getCategoryName } from '@/data/categoryName'
import { useStore } from '@/data/StoreProvider'
import { TransactionLoadState } from '@/features/transactions/TransactionLoadState'
import { useTransactionData, type TransactionData } from '@/features/transactions/useTransactionData'
import { formatRupiah } from '@/lib/money'
import { ImportError, parseFamfinaRows, planFamfinaImport } from './famfinaImport'

type ParsedRows = ReturnType<typeof parseFamfinaRows>
type Preview = Awaited<ReturnType<typeof planFamfinaImport>>

const maxFileBytes = 2 * 1024 * 1024

export function ImportTransactionsPage() {
  const { t } = useTranslation()
  const { data, failed, retry } = useTransactionData()

  return <section className="space-y-4 p-4">
    <h1 className="text-2xl font-semibold">{t('import.title')}</h1>
    {data && !failed ? <ImportForm data={data} /> : <TransactionLoadState failed={failed} retry={retry} />}
  </section>
}

function ImportForm({ data: { wallets, categories, items, revision, pendingIds } }: { data: TransactionData }) {
  const { t } = useTranslation()
  const store = useStore()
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
    if (!file) return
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
    if (!plan?.transactions.length || plan.balanceError || pending || pendingIds.size || saving) return
    setSaving(true)
    setError(null)
    try {
      await store.importTransactions(revision, plan)
      setDone(plan.transactions.length)
      setRows(null)
    } catch (failure) {
      setError(new ImportError(failure instanceof Error && failure.message === 'import-stale' ? 'stale' : 'save'))
    } finally {
      setSaving(false)
    }
  }

  const walletMap = new Map([...wallets, ...(plan?.wallets ?? [])].map(wallet => [wallet.id, wallet.name]))
  const categoryMap = new Map([...categories, ...(plan?.categories ?? [])].map(category => [category.id, getCategoryName(category, t)]))
  return <>
    <p className="text-sm text-muted-foreground">{t('import.description')}</p>
    <Label htmlFor="famfina-file">{t('import.file')}</Label>
    <Input id="famfina-file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      disabled={reading || saving} onChange={event => void chooseFile(event)} />
    {(reading || (rows && !validated)) && <p role="status">{t('import.reading')}</p>}
    {problem && <p role="alert" className="text-sm text-destructive">{t(`import.errors.${problem.message}`, problem.details)}</p>}
    {done !== null && <div className="space-y-2">
      <p role="status">{t('import.saved', { count: done })}</p>
      <Link to="/transactions" className="underline">{t('page.transactions')}</Link>
    </div>}
    {plan && <section className="space-y-3 rounded-xl border p-4">
      <h2 className="font-semibold">{t('import.preview')}</h2>
      <p>{t('import.count', { count: plan.transactions.length })}</p>
      {plan.skipped > 0 && <p className="text-sm">{t('import.skipped', { count: plan.skipped })}</p>}
      {plan.wallets.length > 0 && <p className="break-words text-sm">
        {t('import.newWallets', { names: plan.wallets.map(wallet => wallet.name).join(', ') })}
      </p>}
      {plan.categories.length > 0 && <p className="break-words text-sm">
        {t('import.newCategories', { names: plan.categories.map(category => category.name).join(', ') })}
      </p>}
      {plan.balanceError && <p role="alert" className="break-words text-sm text-destructive">{t('import.errors.balance', plan.balanceError)}</p>}
      {plan.transactions.length > 0 && <>
        <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border px-3">
          {plan.transactions.map(item => <li key={item.id} className="space-y-1 break-words py-2 text-sm">
            <p className="font-medium">{t(`transactions.types.${item.type}`)} · {formatRupiah(item.amount)}</p>
            <p>{item.date} · {walletMap.get(item.walletId)}{item.toWalletId && ` → ${walletMap.get(item.toWalletId)}`}</p>
            {(item.categoryId || item.note) && <p className="text-muted-foreground">
              {[item.categoryId && categoryMap.get(item.categoryId), item.note].filter(Boolean).join(' · ')}
            </p>}
          </li>)}
        </ul>
        {(pending || pendingIds.size > 0) && <p role="status" className="text-sm">{t('import.pending')}</p>}
        <Button className="h-11 w-full sm:w-auto" disabled={saving || Boolean(plan.balanceError) || pending || pendingIds.size > 0}
          onClick={() => void save()}>{t(saving ? 'import.saving' : 'import.confirm')}</Button>
      </>}
    </section>}
  </>
}
