import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryStore } from '@/data/memory/memoryStore'
import { renderApp } from '@/test/renderApp'

test('creates a weekly budget and opens its transaction history', async () => {
  const user = userEvent.setup()
  const { store, router } = renderApp('/budgets')
  await user.click(await screen.findByRole('button', { name: 'Tambah anggaran' }))
  expect(router.state.location.pathname).toBe('/budgets/new')
  expect(screen.queryByRole('link', { name: 'Tambah transaksi' })).toBeNull()
  await user.type(screen.getByLabelText('Nama'), 'Makan mingguan')
  await user.type(screen.getByLabelText('Nominal anggaran'), '100000')
  expect(screen.getByLabelText('Nominal anggaran')).toHaveValue('100,000')
  await user.selectOptions(screen.getByLabelText('Periode'), 'weekly')
  await user.selectOptions(screen.getByLabelText('Mulai hari'), '1')
  await user.click(screen.getByText('Pilih kategori'))
  await user.type(screen.getByLabelText('Cari kategori'), 'makan')
  expect(screen.queryByRole('checkbox', { name: 'Belanja' })).toBeNull()
  await user.click(screen.getByRole('checkbox', { name: 'Makanan & Minuman' }))
  await user.click(screen.getByRole('button', { name: 'Selesai' }))
  await user.click(screen.getByRole('button', { name: 'Simpan anggaran' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Anggaran dibuat')
  await user.click(await screen.findByRole('link', { name: 'Makan mingguan' }))
  expect(await screen.findByRole('heading', { name: 'Transaksi dalam anggaran' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Periode sebelumnya' }))
  expect(screen.getByRole('button', { name: 'Periode berikutnya' })).toBeEnabled()
  const seen = vi.fn()
  const off = store.budgets.subscribe(seen)
  expect(seen).toHaveBeenLastCalledWith([expect.objectContaining({
    amount: 100000, period: 'weekly', startDay: 1, categoryIds: ['default-food'],
  })])
  off()
})

test('renaming a budget preserves an amount changed on another device', async () => {
  const user = userEvent.setup()
  const store = createMemoryStore()
  await store.budgets.create({
    id: 'makan', name: 'Makan', amount: 100000, categoryIds: ['default-food'],
    period: 'monthly', startDay: 1, archived: false, createdAt: '2026-01-01T00:00:00.000Z',
  })
  renderApp('/budgets/makan', { store })
  await user.click(await screen.findByRole('button', { name: 'Edit' }))
  await store.budgets.update('makan', { amount: 200000 })
  await user.clear(screen.getByLabelText('Nama'))
  await user.type(screen.getByLabelText('Nama'), 'Makan di luar')
  await user.click(screen.getByRole('button', { name: 'Simpan anggaran' }))
  expect(await screen.findByRole('heading', { name: 'Makan di luar' })).toBeInTheDocument()
  expect(await store.budgets.get('makan')).toMatchObject({ amount: 200000 })
})
