import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useStore } from '@/data/StoreProvider'
import { getCategoryName } from '@/data/categoryName'
import type { TransactionData } from '@/features/transactions/useTransactionData'
import { formatRupiah } from '@/lib/money'
import {
  bankPlan,
  bankRows,
  detectHeader,
  fields,
  mapColumns,
  readBankFile,
  type BankRow,
  type Column,
  type Decisions,
  type Sheet,
} from './bank'

const select = 'block h-11 w-full min-w-0 rounded-xl border bg-card px-2 text-sm'
const panel = 'min-w-0 space-y-3 rounded-2xl border bg-card p-4 text-sm'
type Book = Awaited<ReturnType<typeof readBankFile>>

export function BankImport({ data, busy }: { data: TransactionData; busy(value: boolean): void }) {
  const { t } = useTranslation()
  const [wallet, setWallet] = useState('')
  const [book, setBook] = useState<Book>()
  const [tab, setTab] = useState('')
  const [sheet, setSheet] = useState<Sheet>([])
  const [header, setHeader] = useState(0)
  const [mapping, setMapping] = useState(() => mapColumns([]))
  const [amountMode, setAmountMode] = useState(false)
  const [mdy, setMdy] = useState(false)
  const [english, setEnglish] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [rows, setRows] = useState<BankRow[]>()
  const wallets = data.wallets.filter((w) => !w.archived)

  function chooseHeader(values: Sheet, index: number) {
    setHeader(index)
    const columns = mapColumns(values[index] ?? [])
    setMapping(columns)
    setAmountMode(columns.amount >= 0 && (columns.credit < 0 || columns.debit < 0))
  }
  async function read(run: () => Promise<void>) {
    setError('')
    setReading(true)
    try {
      await run()
    } catch {
      setError(t('bank.format'))
    } finally {
      setReading(false)
    }
  }
  async function load(file: Book, name: string) {
    setTab(name)
    setSheet([])
    if (!name) return
    const values = await file.read(name)
    if (values.length < 2) throw Error('empty')
    setSheet(values)
    chooseHeader(values, detectHeader(values))
  }
  const keys = fields.filter((f) => (amountMode ? f !== 'debit' && f !== 'credit' : f !== 'amount'))
  const assigned = keys.map((k) => mapping[k]).filter((n) => n >= 0)
  const mapped =
    mapping.date >= 0 &&
    (amountMode ? mapping.amount >= 0 : mapping.credit >= 0 && mapping.debit >= 0) &&
    new Set(assigned).size === assigned.length
  if (rows) return <Review rows={rows} data={data} wallet={wallet} back={() => setRows(undefined)} busy={busy} />
  return (
    <fieldset disabled={reading} className={panel}>
      <p>{t('bank.info')}</p>
      <select
        className={select}
        aria-label={t('transactions.chooseWallet')}
        value={wallet}
        onChange={(e) => setWallet(e.target.value)}
      >
        <option value="">{t('transactions.chooseWallet')}</option>
        {wallets.map((w) => (
          <option key={w.id} value={w.id}>
            {w.name}
          </option>
        ))}
      </select>
      {!wallets.length && (
        <Link to="/more/wallets" className="underline">
          {t('manage.title.wallets')}
        </Link>
      )}
      <Input
        type="file"
        aria-label={t('bank.title')}
        accept=".csv,.xlsx"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (!file) return
          setSheet([])
          setBook(undefined)
          if (file.size > 2097152) return setError(t('import.errors.size'))
          void read(async () => {
            const next = await readBankFile(file)
            setBook(next)
            await load(next, next.names.length === 1 ? next.names[0] : '')
          })
        }}
      />
      {book && book.names.length > 1 && (
        <select
          className={select}
          aria-label={t('bank.sheet')}
          value={tab}
          onChange={(e) => void read(() => load(book, e.target.value))}
        >
          <option value="">{t('bank.sheet')}</option>
          {book.names.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      )}
      {!!sheet.length && book && (
        <>
          <label className="block">
            {t('bank.header')}
            <select
              className={select}
              value={header}
              onChange={(e) => chooseHeader(sheet, Number(e.target.value))}
            >
              {sheet.slice(0, Math.max(100, header + 1)).map((r, i) => (
                <option key={i} value={i}>
                  {i + 1} · {r.join(' · ').slice(0, 70)}
                </option>
              ))}
            </select>
          </label>
          <div className="overflow-x-auto rounded-lg bg-muted">
            <table className="w-full text-xs whitespace-nowrap">
              <tbody>
                {sheet.slice(header, header + 6).map((r, i) => (
                  <tr className={i ? 'border-t' : 'font-semibold'} key={i}>
                    {r.map((cell, j) => (
                      <td className="p-2" key={j}>
                        {cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>{t('bank.direction')}</p>
          <select
            className={select}
            aria-label={t('bank.mode')}
            value={Number(amountMode)}
            onChange={(e) => setAmountMode(e.target.value === '1')}
          >
            <option value="0">{t('bank.pair')}</option>
            <option value="1">{t('bank.signed')}</option>
          </select>
          <div className="grid grid-cols-2 gap-3">
            {keys.map((key: Column) => (
              <label key={key} className="min-w-0">
                {t('bank.' + key)} {['date', 'amount', 'credit', 'debit'].includes(key) ? '*' : ''}
                <select
                  className={select}
                  value={mapping[key]}
                  onChange={(e) => setMapping({ ...mapping, [key]: Number(e.target.value) })}
                >
                  <option value="-1">—</option>
                  {sheet[header].map((cell, index) => (
                    <option key={index} value={index}>
                      {index + 1} · {String(cell ?? '')}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              {t('bank.dateFormat')}
              <select className={select} value={Number(mdy)} onChange={(e) => setMdy(e.target.value === '1')}>
                <option value="0">DD/MM/YYYY</option>
                <option value="1">MM/DD/YYYY</option>
              </select>
            </label>
            <label>
              {t('bank.numberFormat')}
              <select
                className={select}
                value={Number(english)}
                onChange={(e) => setEnglish(e.target.value === '1')}
              >
                <option value="0">1.500,00</option>
                <option value="1">1,500.00</option>
              </select>
            </label>
          </div>
          {!mapped && <p>{t('bank.map')}</p>}
          <Button
            className="w-full"
            disabled={!mapped || !wallets.some((w) => w.id === wallet)}
            onClick={() =>
              void read(async () => {
                const parsed = await bankRows(
                  sheet,
                  header,
                  amountMode ? mapping : { ...mapping, amount: -1 },
                  wallet,
                  book.hash,
                  tab,
                  mdy,
                  english,
                )
                if (!parsed.length) setError(t('import.errors.empty'))
                else setRows(parsed)
              })
            }
          >
            {t('bank.review')}
          </Button>
        </>
      )}
      {reading && <p role="status">{t('import.reading')}</p>}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  )
}

function Review({
  data,
  rows,
  wallet,
  back,
  busy,
}: {
  data: TransactionData
  rows: BankRow[]
  wallet: string
  back(): void
  busy(v: boolean): void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const store = useStore()
  const [pending, setPending] = useState(true)
  useEffect(() => store.subscribePending(setPending), [store])
  const [choices, setChoices] = useState<Decisions>({})
  const [revision, setRevision] = useState(data.revision)
  const [saving, setSaving] = useState(false)
  const lock = useRef(false)
  const [error, setError] = useState('')
  const stale = revision !== data.revision
  const plan = bankPlan(rows, wallet, data, stale ? {} : choices)
  const name = (id: string) => data.wallets.find((w) => w.id === id)?.name
  const sync = pending || data.pendingIds.size > 0
  const count = plan.transactions.length
  const blocked = !count || count > 499 || sync || stale || saving || plan.issue || plan.blocked
  async function save() {
    if (blocked || lock.current) return
    lock.current = true
    setSaving(true)
    busy(true)
    setError('')
    try {
      await store.importTransactions(data.revision, {
        transactions: plan.transactions,
        categories: [],
        wallets: [],
        openingBalances: Object.fromEntries(data.wallets.map((w) => [w.id, w.initialBalance])),
      })
      navigate('/transactions', { replace: true, state: { importIds: plan.transactions.map((x) => x.id) } })
    } catch (e) {
      setError(
        t(e instanceof Error && e.message === 'import-stale' ? 'import.errors.stale' : 'import.errors.save'),
      )
    } finally {
      lock.current = false
      setSaving(false)
      busy(false)
    }
  }
  return (
    <fieldset className="min-w-0 space-y-4" disabled={saving}>
      <div className="flex items-center justify-between gap-2">
        <strong>
          {name(wallet)} · {rows.length}
        </strong>
        <Button variant="outline" onClick={back}>
          {t('bank.columns')}
        </Button>
      </div>
      {stale && !saving && <p role="alert">{t('import.errors.stale')}</p>}
      {['invalid', 'similar', 'transfer', 'new', 'duplicate'].map((status) => {
        const group = plan.review.filter((r) => r.status === status)
        if (!group.length) return null
        return (
          <section className="space-y-2" key={status}>
            <h2 className="font-semibold">
              {t('bank.' + status)} · {group.length}
            </h2>
            {group.map((r) => {
              const change = (patch: Decisions[number]) =>
                setChoices({ ...choices, [r.line]: { ...choices[r.line], ...patch } })
              return (
                <div key={r.id} className={panel}>
                  <div className="flex justify-between gap-2">
                    <span className="min-w-0 break-words">
                      #{r.line} · {r.note || '—'}
                    </span>
                    <strong className="shrink-0">{r.value ? formatRupiah(r.value) : t('bank.invalid')}</strong>
                  </div>
                  {r.existing ? (
                    <p>
                      {r.existing.date} · {r.existing.note} · {formatRupiah(r.existing.amount)}
                    </p>
                  ) : (
                    <>
                      <label className="block">
                        {t('bank.date')} {r.time}
                        <Input
                          type="date"
                          value={r.date}
                          min="0001-01-01"
                          max="9999-12-31"
                          onChange={(e) => change({ date: e.target.value, action: undefined })}
                        />
                      </label>
                      {r.opposite.map((x) => (
                        <p key={x.id}>
                          {t('bank.opposite')} · {name(x.walletId)} · {x.note}
                        </p>
                      ))}
                      <select
                        className={select}
                        aria-label={t('bank.action')}
                        value={r.action}
                        onChange={(e) => change({ action: e.target.value })}
                      >
                        <option value="">{t('bank.action')}</option>
                        {r.value && r.date ? (
                          <>
                            {r.candidates.map((x) => (
                              <option key={x.id} value={'match:' + x.id}>
                                {t('bank.match')} · {x.note || x.date} ·{' '}
                                {x.toWalletId ? name(x.toWalletId) : t('transactions.types.' + x.type)} ·{' '}
                                {x.id.slice(0, 10)}
                              </option>
                            ))}
                            {r.opposite.map((x) => (
                              <option key={x.id} value={'pair:' + x.id}>
                                {t('bank.pairTransfer')} · {name(x.walletId)} · {x.note || x.date}
                              </option>
                            ))}
                            <option value="add">
                              {t('bank.add')} · {t('transactions.types.' + r.type)}
                            </option>
                            <option value="transfer">{t('transactions.types.transfer')}</option>
                          </>
                        ) : null}
                        <option value="skip">{t('bank.skip')}</option>
                      </select>
                      {r.action.startsWith('pair:') && <p className="font-semibold">{t('bank.convert')}</p>}
                      {r.action === 'add' && (
                        <select
                          className={select}
                          aria-label={t('transactions.chooseCategory')}
                          value={r.category}
                          onChange={(e) => change({ category: e.target.value })}
                        >
                          <option value="">{t('transactions.chooseCategory')}</option>
                          {data.categories
                            .filter((c) => !c.archived && c.type === r.type)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {getCategoryName(c, t)}
                              </option>
                            ))}
                        </select>
                      )}
                      {r.action === 'transfer' && (
                        <>
                          <select
                            className={select}
                            aria-label={t('transactions.chooseWallet')}
                            value={r.other}
                            onChange={(e) => change({ other: e.target.value })}
                          >
                            <option value="">
                              {t(r.value > 0 ? 'transactions.source' : 'transactions.target')}
                            </option>
                            {data.wallets
                              .filter((w) => !w.archived && w.id !== wallet)
                              .map((w) => (
                                <option key={w.id} value={w.id}>
                                  {w.name}
                                </option>
                              ))}
                          </select>
                          <label className="block">
                            {t(r.value < 0 ? 'bank.included' : 'bank.extra')}
                            <Input
                              inputMode="numeric"
                              placeholder="0"
                              value={choices[r.line]?.fee ?? r.suggestedFee}
                              onChange={(e) => change({ fee: e.target.value })}
                            />
                          </label>
                        </>
                      )}
                      {!r.valid && (
                        <p className="text-destructive">
                          {t(r.action.startsWith('match:') ? 'bank.used' : 'bank.check')}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )
            })}
          </section>
        )
      })}
      <div className={panel}>
        <h2 className="font-bold">
          {name(wallet)} ·{' '}
          {t('import.sourceRows', {
            count: plan.review.filter(
              (x) => x.valid && (['add', 'transfer'].includes(x.action) || x.action.startsWith('pair:')),
            ).length,
          })}
        </h2>
        <p>
          {t('bank.credit')} +{formatRupiah(plan.incoming)} · {t('bank.debit')} −{formatRupiah(plan.outgoing)}
        </p>
        <p className="font-semibold">
          {t('bank.net')} {formatRupiah(plan.incoming - plan.outgoing)}
        </p>
        {plan.difference !== undefined && (
          <p>
            {plan.end} · {t('bank.diff')} {formatRupiah(plan.difference)}{' '}
            <Link className="underline" to={'/more/wallets/' + encodeURIComponent(wallet) + '/reconcile'}>
              {t('bank.reconcile')}
            </Link>
          </p>
        )}
        {plan.issue && (
          <p role="alert">
            {t('bank.short', {
              wallet: name(plan.issue.walletId),
              date: plan.issue.date,
              amount: formatRupiah(plan.shortage!),
            })}
          </p>
        )}
        {count > 499 && <p role="alert">{t('import.errors.tooMany')}</p>}
        {sync && <p role="status">{t('import.pending')}</p>}
        {error && <p role="alert">{error}</p>}
        {stale && !saving && (
          <Button
            variant="outline"
            className="h-auto whitespace-normal"
            onClick={() => {
              setChoices({})
              setRevision(data.revision)
              setError('')
            }}
          >
            {t('bank.stale')}
          </Button>
        )}
        <Button className="w-full" disabled={Boolean(blocked)} onClick={save}>
          {t(saving ? 'import.saving' : 'import.saveCount', { count })}
        </Button>
      </div>
    </fieldset>
  )
}
