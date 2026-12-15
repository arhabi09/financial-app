import { localToday } from '@/lib/date'
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Transaction } from '@/data/types'
import { createMemoryStore } from '@/data/memory/memoryStore'
import { renderApp } from '@/test/renderApp'

async function setup(path: string, store = createMemoryStore()) {
  for (const [id, name, initialBalance] of [['cash', 'Tunai', 100000], ['bank', 'Bank', 0]] as const) {
    await store.wallets.create({ id, name, initialBalance, type: 'cash', icon: 'wallet', color: '#333333', archived: false, createdAt: '2026-01-01' })
  }
  const user = userEvent.setup()
  return { user, ...renderApp(path, { store }) }
}

test('records an expense then filters by its note', async () => {
  const { user } = await setup('/transactions/new')
  await user.type(await screen.findByLabelText('Nominal'), '25000')
  expect(screen.getByLabelText('Nominal')).toHaveValue('25,000')
  await user.click(screen.getByLabelText('Dompet asal'))
  await user.click(screen.getByRole('button', { name: 'Tunai' }))
  await user.click(screen.getByRole('button', { name: /Pilih kategori/ }))
  await user.click(screen.getByRole('button', { name: 'Makanan & Minuman' }))
  await user.type(screen.getByLabelText('Catatan'), 'Makan siang')
  await user.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(await screen.findByText('Transaksi tersimpan')).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: /Makan siang/ })).toBeInTheDocument()
  await user.type(screen.getByLabelText('Cari catatan'), 'tidak ada')
  expect(screen.queryByRole('link', { name: /Makan siang/ })).not.toBeInTheDocument()
})

test('transfer rejects insufficient funds and deleting it also removes the fee', async () => {
  const { user } = await setup('/transactions/new')
  await user.click(await screen.findByRole('button', { name: 'Transfer' }))
  await user.type(screen.getByLabelText('Nominal'), '99000')
  await user.click(screen.getByLabelText('Dompet asal'))
  await user.click(screen.getByRole('button', { name: 'Tunai' }))
  await user.click(screen.getByLabelText('Dompet tujuan'))
  await user.click(screen.getByRole('button', { name: 'Bank' }))
  await user.type(screen.getByLabelText('Biaya admin'), '2000')
  await user.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Rp 100.000')
  await user.clear(screen.getByLabelText('Nominal'))
  await user.type(screen.getByLabelText('Nominal'), '85000')
  await user.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(await screen.findByRole('link', { name: /Biaya Admin/ })).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: /Transfer/ }))
  await user.click(await screen.findByRole('button', { name: 'Hapus transaksi' }))
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Hapus' }))
  expect(await screen.findByRole('heading', { name: 'Belum ada transaksi' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Urungkan' }))
  expect(await screen.findByRole('link', { name: /Biaya Admin/ })).toHaveTextContent('2.000')
  expect(await screen.findByRole('link', { name: /Transfer/ })).toHaveTextContent('85.000')
})

test('pasting an ambiguous decimal never records a different amount', async () => {
  const { user } = await setup('/transactions/new')
  const amount = await screen.findByLabelText('Nominal')
  await user.click(amount)
  await user.paste('12.50')
  await user.click(screen.getByLabelText('Dompet asal'))
  await user.click(screen.getByRole('button', { name: 'Tunai' }))
  await user.click(screen.getByRole('button', { name: /Pilih kategori/ }))
  await user.click(screen.getByRole('button', { name: 'Makanan & Minuman' }))
  await user.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('nominal Rupiah bulat')
  expect(amount).toHaveValue('12.50')
})

test.each([
  ['type=income&month=2026-02', 'February income', ['January income', 'February expense']],
  ['type=expense&year=2026', 'February expense', ['February income', 'January income', 'Prior year expense']],
])('opens a summary link for %s', async (query, included, excluded) => {
  const store = createMemoryStore()
  const { router } = await setup('/transactions?' + query, store)
  await store.transactions.commit(null, {
    put: ([
      { id: 'jan', date: '2026-01-10', type: 'income', note: 'January income' },
      { id: 'feb', date: '2026-02-12', type: 'income', note: 'February income' },
      { id: 'expense', date: '2026-02-13', type: 'expense', note: 'February expense' },
      { id: 'prior', date: '2025-01-13', type: 'expense', note: 'Prior year expense' },
      { id: 'adjustment', date: '2026-02-14', type: included === 'February income' ? 'income' : 'expense', balanceAdjustment: true, note: 'Balance correction' },
    ] satisfies Pick<Transaction, 'id' | 'date' | 'type' | 'note' | 'balanceAdjustment'>[]).map(entry => ({
      amount: 1000, walletId: 'cash', createdAt: '2026-02-14T10:00:00.000Z',
      updatedAt: '2026-02-14T10:00:00.000Z', ...entry,
    })),
    remove: [],
  })

  expect(await screen.findByRole('link', { name: new RegExp(included) })).toBeInTheDocument()
  for (const note of [...excluded, 'Balance correction']) {
    expect(screen.queryByRole('link', { name: new RegExp(note) })).not.toBeInTheDocument()
  }
  expect(router.state.location.search).toBe('?' + query)
})

test('wallet sheets show balances and never offer the placeholder as a choice', async () => {
  const { user } = await setup('/transactions/new')
  await user.click(await screen.findByRole('button', { name: 'Transfer' }))
  await user.click(screen.getByLabelText('Dompet asal'))
  const sheet = within(screen.getByRole('dialog'))
  expect(sheet.queryByRole('button', { name: 'Pilih dompet' })).toBeNull()
  expect(sheet.getByText('Rp 100.000')).toBeVisible()
  await user.type(sheet.getByLabelText('Cari dompet'), 'tun')
  expect(sheet.queryByRole('button', { name: 'Bank' })).toBeNull()
  await user.click(sheet.getByRole('button', { name: 'Tunai' }))
  await user.click(screen.getByLabelText('Dompet tujuan'))
  expect(screen.queryByRole('button', { name: 'Tunai' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Bank' }))
  expect(screen.getByLabelText('Dompet asal')).toHaveValue('cash')
})

test('creates and selects a category without submitting or clearing the transaction draft', async () => {
  const { user, store } = await setup('/transactions/new')
  const commit = vi.spyOn(store.transactions, 'commit')
  await user.click(await screen.findByText('+5rb'))
  await user.click(screen.getByText('+10rb'))
  await user.type(screen.getByLabelText('Catatan'), 'Bus kota')
  await user.click(screen.getByLabelText('Dompet asal'))
  await user.click(screen.getByRole('button', { name: 'Tunai' }))
  expect(screen.getByText('Rp 85.000')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Pilih kategori')
  await user.click(screen.getByLabelText('Kategori'))
  await user.type(screen.getByLabelText('Cari kategori'), 'BELAN')
  expect(screen.getByRole('button', { name: 'Belanja' })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Makanan & Minuman' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Tambah kategori' }))
  await user.type(screen.getByLabelText('Nama'), 'Perjalanan kantor')
  await user.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByLabelText('Kategori')).toHaveTextContent('Perjalanan kantor')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByLabelText('Nominal')).toHaveValue('15,000')
  expect(screen.getByLabelText('Catatan')).toHaveValue('Bus kota')
  expect(commit).not.toHaveBeenCalled()
})

test('a transfer with one wallet can create the second wallet in place', async () => {
  const { user, store } = await setup('/transactions/new')
  await act(() => store.wallets.update('bank', { archived: true }))
  await user.click(await screen.findByRole('button', { name: 'Transfer' }))
  expect(screen.getByText(/Transfer perlu dua/)).toBeVisible()
  await user.click(screen.getByLabelText('Dompet asal'))
  await user.click(screen.getByRole('button', { name: 'Tunai' }))
  await user.click(screen.getByLabelText('Dompet tujuan'))
  await user.click(screen.getByRole('button', { name: 'Tambah dompet' }))
  await user.type(screen.getByLabelText('Nama'), 'Tabungan')
  await user.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByLabelText('Dompet tujuan')).toHaveTextContent('Tabungan')
  expect(screen.queryByText(/Transfer perlu dua/)).toBeNull()
  await user.click(screen.getByText('+50rb'))
  await user.type(screen.getByLabelText('Biaya admin'), '2500')
  expect(screen.getByText('Rp 47.500')).toBeVisible()
  expect(screen.getByText('Rp 50.000')).toBeVisible()
})

async function seededList() {
  const store = createMemoryStore()
  const date = localToday()
  await store.transactions.commit(null, { put: [{
    id: 'bus', walletId: 'cash', type: 'expense', amount: 5000, note: 'Bus kota', date,
    categoryId: 'default-food', createdAt: date, updatedAt: date,
  }], remove: [] })
  return setup('/transactions', store)
}

test('editing preserves the search, selected category and scroll, and reset clears them', async () => {
  const { user } = await seededList()
  await user.type(await screen.findByLabelText('Cari catatan'), 'bus')
  await user.click(screen.getByLabelText('Kategori'))
  await user.click(screen.getByRole('button', { name: 'Makanan & Minuman' }))
  const root = document.scrollingElement ?? document.documentElement
  root.scrollTop = 230
  fireEvent.scroll(window)
  await user.click(screen.getByRole('link', { name: /Bus kota/ }))
  await user.click(await screen.findByText('+5rb'))
  expect(screen.getByText('Rp 90.000')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(await screen.findByLabelText('Cari catatan')).toHaveValue('bus')
  expect(root.scrollTop).toBe(230)
  expect(screen.getByLabelText('Kategori')).toHaveTextContent('Makanan & Minuman')
  await user.click(screen.getByText('Reset filter'))
  expect(screen.getByLabelText('Cari catatan')).toHaveValue('')
  expect(screen.getByLabelText('Kategori')).toHaveValue('')
})

test('swipe only reveals actions and duplicate starts an independent unsaved copy', async () => {
  const { user, store } = await seededList()
  const commit = vi.spyOn(store.transactions, 'commit')
  const row = await screen.findByRole('link', { name: /Bus kota/ })
  fireEvent.touchStart(row, { touches: [{ clientX: 220, clientY: 10 }] })
  fireEvent.touchEnd(row, { changedTouches: [{ clientX: 100, clientY: 15 }] })
  await user.click(screen.getByRole('link', { name: 'Duplikat' }))
  expect(await screen.findByLabelText('Nominal')).toHaveValue('5,000')
  expect(screen.getByLabelText('Catatan')).toHaveValue('Bus kota')
  expect(commit).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(commit.mock.calls[0][1].put[0].id).not.toBe('bus')
  expect(await screen.findAllByRole('link', { name: /Bus kota/ })).toHaveLength(2)
})

test('FAB back from a changed draft confirms before returning to the transaction list', async () => {
  const { user, router } = await setup('/transactions')
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  try {
    await user.click(await screen.findByRole('link', { name: 'Tambah transaksi' }))
    await user.click(await screen.findByText('+5rb'))
    await user.click(screen.getByRole('button', { name: 'Kembali' }))
    expect(screen.getByLabelText('Nominal')).toHaveValue('5,000')
    await user.click(screen.getByRole('button', { name: 'Kembali' }))
    expect(router.state.location.pathname).toBe('/transactions')
  } finally {
    confirm.mockRestore()
  }
})
