import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryStore } from '@/data/memory/memoryStore'
import { addDays, occurrence } from '@/features/recurring/schedule'
import { localToday } from '@/lib/date'
import { renderApp } from '@/test/renderApp'

test('creates a savings wallet and opens both prefilled transfer forms from its goal', async () => {
  const user = userEvent.setup()
  const store = createMemoryStore()
  await store.wallets.create({
    id: 'cash', name: 'Tunai', type: 'cash', initialBalance: 100_000,
    icon: 'wallet', color: '#2563eb', archived: false, createdAt: new Date().toISOString(),
  })
  const today = localToday()
  const payday = addDays(today, -1)
  const schedule = { frequency: 'monthly', interval: 1, startDate: payday } as const
  const now = new Date().toISOString()
  await store.transactions.commit(null, { remove: [], put: [{
    id: 'payday', type: 'income', amount: 50_000, walletId: 'cash', categoryId: 'default-salary',
    date: payday, note: '', createdAt: now, updatedAt: now,
  }] })
  renderApp('/budgets', { store })
  await user.click(await screen.findByRole('link', { name: 'Target' }))
  await user.click(screen.getByRole('link', { name: 'Tambah target' }))
  await user.type(await screen.findByLabelText('Nama target'), 'Dana darurat')
  await user.type(screen.getByLabelText('Nominal target'), '100000')
  fireEvent.change(screen.getByLabelText('Tenggat (opsional)'), {
    target: { value: occurrence({ ...schedule, startDate: today }, 1) },
  })
  await user.click(screen.getByRole('button', { name: 'Simpan target' }))
  expect(await screen.findByRole('heading', { name: 'Dana darurat' })).toBeInTheDocument()
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')

  const [goal] = await new Promise<import('@/data/types').SavingsGoal[]>(resolve => {
    const off = store.goals.subscribe(resolve)
    off()
  })
  expect(await store.wallets.get(goal.walletId)).toMatchObject({ type: 'savings', name: 'Dana darurat' })
  await user.click(screen.getByRole('link', { name: /^Setor$/ }))
  expect(await screen.findByLabelText('Dompet tujuan')).toHaveTextContent('Dana darurat')
  await user.click(screen.getByLabelText('Dompet asal'))
  await user.click(screen.getByRole('button', { name: 'Tunai' }))
  await user.type(screen.getByLabelText('Nominal'), '25000')
  await user.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(await screen.findByRole('progressbar')).toHaveAttribute('aria-valuenow', '25')
  expect(screen.getByRole('link', { name: /Setoran/ })).toHaveTextContent('Rp 25.000')
  await user.click(await screen.findByRole('link', { name: 'Atur setoran rutin' }))
  expect(await screen.findByLabelText('Dompet tujuan')).toHaveTextContent('Dana darurat')
  expect(screen.getByLabelText('Dompet asal')).toHaveValue('cash')
  expect(screen.getByLabelText('Nominal')).toHaveValue('75,000')
  await user.click(screen.getByRole('button', { name: 'Simpan jadwal' }))
  expect(await screen.findByRole('heading', { name: 'Dana darurat' })).toBeInTheDocument()
  const seen = vi.fn()
  const off = store.recurring.subscribe(seen)
  expect(seen).toHaveBeenLastCalledWith([expect.objectContaining({
    type: 'transfer', walletId: 'cash', toWalletId: goal.walletId, amount: 75_000,
    frequency: 'monthly', startDate: occurrence(schedule, 1),
  })])
  off()
})
