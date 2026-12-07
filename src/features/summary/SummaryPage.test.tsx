import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryStore } from '@/data/memory/memoryStore'
import { localToday } from '@/lib/date'
import { renderApp } from '@/test/renderApp'

test('renders spending and current budgets in month view and twelve months in year view', async () => {
  const store = createMemoryStore()
  const date = localToday()
  const now = new Date().toISOString()
  await store.wallets.create({ id: 'cash', name: 'Tunai', initialBalance: 100000, type: 'cash', icon: 'wallet', color: '#112233', archived: false, createdAt: now })
  await store.budgets.create({ id: 'food', name: 'Makan bulanan', amount: 50000, categoryIds: ['default-food'], period: 'monthly', startDay: 1, createdAt: now, archived: false })
  await store.transactions.commit(null, { remove: [], put: [
    { id: 'lunch', type: 'expense', amount: 25000, walletId: 'cash', categoryId: 'default-food', date, note: '', createdAt: now, updatedAt: now },
  ] })
  const user = userEvent.setup()
  renderApp('/', { store })
  expect(await screen.findByRole('heading', { name: 'Pengeluaran per kategori' })).toBeInTheDocument()
  expect(screen.getByText('Makanan & Minuman')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Makan bulanan' })).toBeInTheDocument()
  expect(screen.getByText('Rp 75.000')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Tahun' }))
  expect(await screen.findByRole('heading', { name: 'Arus kas bulanan' })).toBeInTheDocument()
  await user.click(screen.getByText('Lihat angka per bulan'))
  expect(screen.getAllByRole('row')).toHaveLength(13)
})

test('a budget read error leaves monthly and yearly financial reports available', async () => {
  const store = createMemoryStore()
  store.budgets.subscribe = (_onChange, onError) => {
    onError?.(new Error('Budget unavailable'))
    return () => {}
  }
  const user = userEvent.setup()
  renderApp('/', { store })
  expect(await screen.findByRole('heading', { name: 'Pengeluaran per kategori' })).toBeInTheDocument()
  expect(screen.getByRole('alert')).toHaveTextContent('Data gagal dimuat.')
  await user.click(screen.getByRole('button', { name: 'Tahun' }))
  expect(await screen.findByRole('heading', { name: 'Arus kas bulanan' })).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
