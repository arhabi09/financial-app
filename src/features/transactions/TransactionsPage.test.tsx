import { screen, within } from '@testing-library/react'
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
  await user.selectOptions(screen.getByLabelText('Dompet asal'), 'cash')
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
  await user.selectOptions(screen.getByLabelText('Dompet asal'), 'cash')
  await user.selectOptions(screen.getByLabelText('Dompet tujuan'), 'bank')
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
})

test('pasting an ambiguous decimal never records a different amount', async () => {
  const { user } = await setup('/transactions/new')
  const amount = await screen.findByLabelText('Nominal')
  await user.click(amount)
  await user.paste('12.50')
  await user.selectOptions(screen.getByLabelText('Dompet asal'), 'cash')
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
