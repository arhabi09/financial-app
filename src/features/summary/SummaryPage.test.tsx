import { screen, within } from '@testing-library/react'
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
  renderApp('/summary', { store })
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
  renderApp('/summary', { store })
  expect(await screen.findByRole('heading', { name: 'Pengeluaran per kategori' })).toBeInTheDocument()
  expect(screen.getByRole('alert')).toHaveTextContent('Data gagal dimuat.')
  await user.click(screen.getByRole('button', { name: 'Tahun' }))
  expect(await screen.findByRole('heading', { name: 'Arus kas bulanan' })).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('dashboard cards drill down to the selected period and preserve its filters', async () => {
  const store = createMemoryStore()
  const date = '2025-06-12'
  const metadata = { date, createdAt: date, updatedAt: date, walletId: 'cash' }
  await store.wallets.create({ id: 'cash', name: 'Tunai', initialBalance: 100000, type: 'cash', icon: 'wallet', color: '#112233', archived: false, createdAt: '2025-05-01' })
  await store.transactions.commit(null, { remove: [], put: [
    { ...metadata, id: 'salary', type: 'income', amount: 200000, categoryId: 'default-salary', note: 'Gaji Juni' },
    { ...metadata, id: 'lunch', type: 'expense', amount: 25000, categoryId: 'default-food', note: 'Kopi sore' },
    { ...metadata, id: 'correction', type: 'expense', amount: 5000, balanceAdjustment: true, note: 'Hitung uang' },
    { ...metadata, date: '2025-07-01', id: 'later', type: 'income', amount: 10000, categoryId: 'default-salary', note: 'Gaji Juli' },
  ] })
  const user = userEvent.setup()
  renderApp('/?period=2025-06&mode=month', { store })

  await user.click(await screen.findByRole('link', { name: /Saldo akhir.*Rp 270\.000/i }))
  expect(await screen.findByRole('heading', { name: /saldo akhir/i })).toBeVisible()
  expect(screen.getByText('Tunai')).toBeVisible()
  expect(screen.getByText('Penyesuaian saldo')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Lihat dompet' })).toHaveAttribute('href', '/wallets')

  await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Ringkasan' }))
  await user.click(await screen.findByRole('link', { name: /Pemasukan.*Rp 200\.000/i }))
  expect(await screen.findByText('Gaji Juni')).toBeVisible()
  expect(screen.queryByText('Gaji Juli')).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Lihat semua transaksi' })).toHaveAttribute('href', '/transactions?type=income&month=2025-06')

  await user.click(within(screen.getByRole('main')).getByRole('link', { name: 'Ringkasan' }))
  await user.click(await screen.findByRole('link', { name: /Pengeluaran.*Rp 25\.000/i }))
  expect(await screen.findByText('Kopi sore')).toBeVisible()
  expect(screen.queryByText('Hitung uang')).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Lihat semua transaksi' })).toHaveAttribute('href', '/transactions?type=expense&month=2025-06')
})
