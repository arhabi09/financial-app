import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryStore } from '@/data/memory/memoryStore'
import type { DataStore, LedgerSnapshot } from '@/data/store'
import type { RecurringRule } from '@/data/types'
import { renderApp } from '@/test/renderApp'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 10))
})
afterEach(() => vi.useRealTimers())

async function setup(path: string, store = createMemoryStore()) {
  await store.wallets.create({ id: 'bank', name: 'BCA', initialBalance: 5_000_000, type: 'bank', icon: 'wallet', color: '#333333', archived: false, createdAt: '2026-01-01' })
  const user = userEvent.setup()
  return { user, ...renderApp(path, { store }) }
}

function snapshot<T>(subscribe: (listener: (value: T) => void) => () => void) {
  return new Promise<T>(resolve => {
    const off = subscribe(value => { queueMicrotask(() => off()); resolve(value) })
  })
}
const ledger = (store: DataStore) => snapshot<LedgerSnapshot>(listener => store.transactions.subscribeLedger(listener))

const rent: RecurringRule = {
  id: 'kos', type: 'expense', amount: 1_500_000, walletId: 'bank', categoryId: 'default-food', note: 'Sewa kos',
  frequency: 'monthly', interval: 1, startDate: '2026-11-05', mode: 'confirm', generatedCount: 0, paused: false,
  createdAt: '2026-11-01', updatedAt: '2026-11-01',
}

test('creates a monthly schedule and lists its next date', async () => {
  const { user } = await setup('/more/recurring')
  await user.click(await screen.findByRole('link', { name: 'Tambah jadwal' }))
  await user.type(await screen.findByLabelText('Nominal'), '1500000')
  await user.click(screen.getByLabelText('Kategori'))
  await user.click(screen.getByRole('button', { name: 'Makanan & Minuman' }))
  await user.click(screen.getByLabelText('Dompet asal'))
  await user.click(screen.getByRole('button', { name: 'BCA' }))
  await user.type(screen.getByLabelText('Catatan'), 'Sewa kos')
  await user.clear(screen.getByLabelText('Mulai tanggal'))
  await user.type(screen.getByLabelText('Mulai tanggal'), '2026-12-25')
  await user.click(screen.getByRole('button', { name: 'Simpan jadwal' }))
  const row = (await screen.findByText('Sewa kos')).closest('li')!
  expect(row).toHaveTextContent('Rp 1.500.000 · Bulanan · Konfirmasi dulu')
  expect(row).toHaveTextContent('Berikutnya 25 Des')
})

test('confirms a due occurrence through the editor and skips another', async () => {
  const store = createMemoryStore()
  await store.recurring.create(rent)
  const { user } = await setup('/transactions', store)
  const due = await screen.findByRole('region', { name: /Jatuh tempo/ })
  expect(within(due).getAllByRole('listitem')).toHaveLength(2)
  expect(screen.getByText('2 transaksi jatuh tempo')).toBeInTheDocument()

  await user.click(within(due).getAllByRole('link', { name: 'Konfirmasi Sewa kos' })[0])
  expect(await screen.findByText(/Mengonfirmasi jadwal Sewa kos/)).toBeInTheDocument()
  expect(screen.getByLabelText('Tanggal')).toHaveValue('2026-11-05')
  await user.clear(screen.getByLabelText('Nominal'))
  await user.type(screen.getByLabelText('Nominal'), '1600000')
  await user.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(await screen.findByText('Transaksi tersimpan')).toBeInTheDocument()

  await user.click(within(await screen.findByRole('region', { name: /Jatuh tempo/ })).getByRole('button', { name: 'Lewati Sewa kos' }))
  await waitFor(() => expect(screen.queryByRole('region', { name: /Jatuh tempo/ })).not.toBeInTheDocument())
  expect((await ledger(store)).items).toEqual([expect.objectContaining({
    id: 'rec-kos-2026-11-05', amount: 1_600_000, date: '2026-11-05', recurringId: 'kos',
  })])
})

test('saving a transaction with repeat on creates a schedule that starts after it', async () => {
  const { user, store } = await setup('/transactions/new')
  await user.click(await screen.findByRole('button', { name: 'Pemasukan' }))
  await user.type(screen.getByLabelText('Nominal'), '8000000')
  await user.click(screen.getByRole('button', { name: /Pilih kategori/ }))
  await user.click(screen.getByRole('button', { name: 'Gaji' }))
  await user.click(screen.getByLabelText('Dompet tujuan'))
  await user.click(screen.getByRole('button', { name: 'BCA' }))
  await user.click(screen.getByRole('switch', { name: 'Ulangi transaksi ini' }))
  await user.click(screen.getByRole('radio', { name: /Catat otomatis/ }))
  await user.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(await screen.findByText('Transaksi tersimpan')).toBeInTheDocument()
  const rules = await snapshot<RecurringRule[]>(listener => store.recurring.subscribe(listener))
  expect(rules).toEqual([expect.objectContaining({
    type: 'income', amount: 8_000_000, categoryId: 'default-salary', startDate: '2026-12-09',
    checkedThrough: '2026-12-09', generatedCount: 1, mode: 'auto', remindDaysBefore: 1,
  })])
  expect((await ledger(store)).items[0].recurringId).toBe(rules[0].id)
  expect(screen.queryByRole('region', { name: /Jatuh tempo/ })).not.toBeInTheDocument()
})

test('two submits while saving a schedule create only one rule', async () => {
  const { user, store } = await setup('/more/recurring/new')
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  const create = vi.spyOn(store.recurring, 'create').mockReturnValue(pending)
  await user.type(await screen.findByLabelText('Nominal'), '5000')
  await user.click(screen.getByLabelText('Kategori'))
  await user.click(screen.getByRole('button', { name: 'Makanan & Minuman' }))
  await user.click(screen.getByLabelText('Dompet asal'))
  await user.click(screen.getByRole('button', { name: 'BCA' }))
  const save = screen.getByRole('button', { name: 'Simpan jadwal' })
  await user.click(save)
  expect(save).toBeDisabled()
  save.closest('form')!.requestSubmit()
  expect(create).toHaveBeenCalledTimes(1)
  finish()
  await screen.findByRole('link', { name: 'Tambah jadwal' })
})
