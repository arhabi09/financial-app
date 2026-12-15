import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryStore } from '@/data/memory/memoryStore'
import { renderApp } from '@/test/renderApp'

test('creates a wallet with a nonnegative whole-Rupiah balance and can archive and restore it', async () => {
  const user = userEvent.setup()
  const { store } = renderApp('/more')
  await user.click(await screen.findByRole('link', { name: 'Dompet' }))
  await user.click(screen.getByRole('button', { name: 'Tambah dompet' }))
  await user.type(screen.getByLabelText('Nama'), 'Tunai')
  const balance = screen.getByLabelText('Saldo awal')
  await user.clear(balance)
  await user.type(balance, '-50000')
  await user.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Saldo awal')
  await user.clear(balance)
  await user.type(balance, '50000')
  expect(balance).toHaveValue('50,000')
  await user.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(await within(await screen.findByRole('listitem')).findByText('Rp 50.000')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Arsipkan Tunai' }))
  await user.click(await screen.findByRole('button', { name: 'Pulihkan Tunai' }))
  expect(await screen.findByRole('button', { name: 'Arsipkan Tunai' })).toBeInTheDocument()
  const wallets = vi.fn()
  const off = store.wallets.subscribe(wallets)
  expect(wallets).toHaveBeenLastCalledWith([expect.objectContaining({ initialBalance: 50000, archived: false })])
  off()
})

test('editing a default category preserves translation until the name changes', async () => {
  const user = userEvent.setup()
  const { store } = renderApp('/more/categories')
  const edit = () => screen.findByRole('button', { name: 'Edit Makanan & Minuman' })
  await user.click(await edit())
  await user.click(screen.getByRole('button', { name: 'Simpan' }))
  expect((await store.categories.get('default-food'))?.nameKey).toBe('category.food')
  await user.click(await edit())
  await user.clear(screen.getByLabelText('Nama'))
  await user.type(screen.getByLabelText('Nama'), 'Jajan')
  await user.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByText('Jajan')).toBeInTheDocument()
  expect(await store.categories.get('default-food')).toMatchObject({ name: 'Jajan' })
  expect((await store.categories.get('default-food'))?.nameKey).toBeUndefined()
})

test('wallet balance includes transfers and expenses and rejects a reduction of the opening balance', async () => {
  const store = createMemoryStore()
  const date = '2026-01-01'
  const fields = { date, note: '', createdAt: date, updatedAt: date }
  await store.wallets.create({ id: 'cash', name: 'Tunai', type: 'cash', initialBalance: 100000, icon: 'wallet', color: '#222222', archived: false, createdAt: date })
  await store.transactions.commit(null, {
    put: [
      { ...fields, id: 'in', walletId: 'bank', toWalletId: 'cash', type: 'transfer', amount: 20000 },
      { ...fields, id: 'out', walletId: 'cash', type: 'expense', amount: 30000 },
    ],
    remove: [],
  })
  const user = userEvent.setup()
  renderApp('/wallets', { store })
  const row = await screen.findByRole('listitem')
  await waitFor(() => expect(within(row).getByText('Rp 90.000')).toBeInTheDocument())
  await user.click(within(row).getByRole('button', { name: 'Edit Tunai' }))
  await user.clear(screen.getByLabelText('Saldo awal'))
  await user.type(screen.getByLabelText('Saldo awal'), '0')
  await user.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Rp 100.000')
  expect((await store.wallets.get('cash'))?.initialBalance).toBe(100000)
})

test('editing a wallet name preserves another device’s balance change', async () => {
  const store = createMemoryStore()
  await store.wallets.create({ id: 'cash', name: 'Tunai', type: 'cash', initialBalance: 100000, icon: 'wallet', color: '#222222', archived: false, createdAt: '2026-01-01' })
  const user = userEvent.setup()
  renderApp('/wallets', { store })
  await user.click(await screen.findByRole('button', { name: 'Edit Tunai' }))
  await act(() => store.wallets.update('cash', { initialBalance: 125000 }))
  expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
  expect(screen.getByLabelText('Saldo awal')).toHaveValue('100,000')
  await user.clear(screen.getByLabelText('Nama'))
  await user.type(screen.getByLabelText('Nama'), 'Uang tunai')
  await user.click(screen.getByRole('button', { name: 'Simpan' }))
  await screen.findByText('Uang tunai')
  expect(await store.wallets.get('cash')).toMatchObject({ initialBalance: 125000 })
})

test('adding a category uses a separate page and keeps the income tab on return', async () => {
  const user = userEvent.setup()
  const { router } = renderApp('/more/categories')
  await user.click(await screen.findByRole('button', { name: 'Pemasukan' }))
  await user.click(screen.getByRole('button', { name: 'Tambah kategori' }))
  expect(router.state.location.pathname).toBe('/more/categories/new')
  expect(screen.getByRole('heading', { level: 1, name: 'Tambah kategori' })).toBeInTheDocument()
  expect(screen.queryByRole('listitem')).toBeNull()
  expect(screen.getByRole('combobox')).toHaveValue('income')
  await user.type(screen.getByLabelText('Nama'), 'Royalti')
  await user.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByText('Royalti')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/more/categories')
})

test('back from the wallet form leaves the list unchanged', async () => {
  const { router } = renderApp('/wallets')
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Tambah dompet' }))
  expect(router.state.location.pathname).toBe('/wallets/new')
  expect(screen.queryByRole('link', { name: 'Tambah transaksi' })).toBeNull()
  await user.type(screen.getByLabelText('Nama'), 'Draf')
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  await act(() => router.navigate(-1))
  expect(screen.getByLabelText('Nama')).toHaveValue('Draf')
  await act(() => router.navigate(-1))
  expect(confirm).toHaveBeenCalledTimes(2)
  confirm.mockRestore()
  expect(router.state.location.pathname).toBe('/wallets')
  expect(screen.queryByText('Draf')).toBeNull()
  expect(screen.queryByLabelText('Nama')).toBeNull()
})

test('a direct edit link to an unknown wallet cannot create a new wallet', async () => {
  const { router } = renderApp('/wallets/missing/edit')
  expect(await screen.findByText('Data tidak ditemukan.')).toBeInTheDocument()
  expect(screen.queryByLabelText('Nama')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Dompet' }))
  expect(router.state.location.pathname).toBe('/wallets')
})

test('cancel restores the previous category list position and selection', async () => {
  const user = userEvent.setup()
  renderApp('/more/categories')
  await user.click(await screen.findByRole('button', { name: 'Pemasukan' }))
  const root = document.scrollingElement ?? document.documentElement
  try {
    root.scrollTop = 380
    await user.click(screen.getByRole('button', { name: 'Tambah kategori' }))
    expect(root.scrollTop).toBe(0)
    await user.click(screen.getByRole('button', { name: 'Batal' }))
    expect(await screen.findByRole('button', { name: 'Pemasukan', pressed: true })).toBeInTheDocument()
    expect(root.scrollTop).toBe(380)
  } finally {
    root.scrollTop = 0
  }
})
