import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryStore } from '@/data/memory/memoryStore'
import { readLedger } from '@/data/ledgerContract'
import { renderApp } from '@/test/renderApp'
import { localToday } from '@/lib/date'
import type { Wallet } from '@/data/types'

const wallet: Wallet = {
  id: 'cash', name: 'Tunai', type: 'cash', initialBalance: 100000, icon: 'wallet',
  color: '#222222', archived: false, createdAt: '2026-01-01',
}

test.each([
  ['125000', '25.000', 'income', 25000, '125.000', '+'],
  ['0', '100.000', 'expense', 100000, '0', '−'],
] as const)('reconciles a counted balance of %s through the wallet list', async (amount, difference, direction, adjustment, final, sign) => {
  const store = createMemoryStore()
  await store.wallets.create(wallet)
  const user = userEvent.setup()
  renderApp('/more/wallets', { store })

  await user.click(await screen.findByRole('link', { name: 'Rekonsiliasi saldo Tunai' }))
  const input = await screen.findByLabelText('Saldo aktual')
  expect(screen.getByText('Rp 100.000')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Simpan penyesuaian' })).not.toBeInTheDocument()
  await user.type(input, '100000')
  expect(await screen.findByText('Saldo sudah cocok.')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Simpan penyesuaian' })).not.toBeInTheDocument()

  await user.clear(input)
  await user.type(input, amount)
  expect(screen.getByText(`${sign}Rp ${difference}`)).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Tinjau penyesuaian' }))
  expect(await screen.findByRole('heading', { name: 'Tinjau penyesuaian' })).toBeVisible()
  expect((await readLedger(store, () => true)).items).toHaveLength(0)
  await user.click(screen.getByRole('button', { name: 'Simpan penyesuaian' }))

  expect(await screen.findByText('Penyesuaian saldo tersimpan.')).toBeVisible()
  expect(await screen.findByText(`Rp ${final}`)).toBeVisible()
  const ledger = await readLedger(store, snapshot => snapshot.items.length === 1)
  expect(ledger.items[0]).toMatchObject({
    type: direction, balanceAdjustment: true, walletId: wallet.id, amount: adjustment, date: localToday(),
  })
  expect(await store.wallets.get(wallet.id)).toEqual(wallet)
  await user.click(screen.getByRole('link', { name: 'Lihat transaksi' }))
  await user.selectOptions(await screen.findByLabelText('Jenis'), 'adjustment')
  await user.click(await screen.findByRole('link', { name: /Penyesuaian saldo.*Tunai/ }))
  expect(await screen.findByRole('heading', { name: 'Penyesuaian saldo' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Hapus transaksi' }))
  await user.click(await screen.findByRole('button', { name: 'Hapus' }))
  await readLedger(store, snapshot => snapshot.items.length === 0)
})

test('blocks reconciliation if it leaves a scheduled expense without funds', async () => {
  const store = createMemoryStore()
  await store.wallets.create(wallet)
  const future = '9999-01-01'
  await store.transactions.commit(null, { remove: [], put: [{
    id: 'future', type: 'expense', walletId: wallet.id, amount: 80000, date: future,
    note: '', createdAt: future, updatedAt: future,
  }] })
  const user = userEvent.setup()
  renderApp('/more/wallets/cash/reconcile', { store })
  await user.type(await screen.findByLabelText('Saldo aktual'), '50000')
  expect(await screen.findByRole('alert')).toHaveTextContent('saldo Tunai negatif')
  expect(screen.getByRole('button', { name: 'Tinjau penyesuaian' })).toBeDisabled()
})

test('requires a new review if the opening balance changes before confirmation', async () => {
  const store = createMemoryStore()
  await store.wallets.create(wallet)
  const user = userEvent.setup()
  renderApp('/more/wallets/cash/reconcile', { store })

  await user.type(await screen.findByLabelText('Saldo aktual'), '125000')
  await user.click(screen.getByRole('button', { name: 'Tinjau penyesuaian' }))
  await act(() => store.wallets.update(wallet.id, { initialBalance: 110000 }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Saldo berubah')
  expect(screen.queryByRole('button', { name: 'Simpan penyesuaian' })).not.toBeInTheDocument()
  expect((await readLedger(store, () => true)).items).toHaveLength(0)

  await user.click(screen.getByRole('button', { name: 'Tinjau penyesuaian' }))
  expect(screen.getByText('+Rp 15.000')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Simpan penyesuaian' }))
  expect((await readLedger(store, () => true)).items).toEqual([expect.objectContaining({ amount: 15000 })])
})
