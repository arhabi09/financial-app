import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { buildDefaultCategories } from '@/data/defaults'
import { createMemoryStore } from '@/data/memory/memoryStore'
import { renderApp } from '@/test/renderApp'
import { parseNatural } from './natural'

const wallets = ['BCA', 'Mandiri', 'DANA', 'GoPay', 'Tunai', 'OCBC'].map((name) => ({
  name,
  id: name,
  archived: false,
  type: 'bank' as const,
  initialBalance: 500000,
  icon: 'wallet',
  color: '#333333',
  createdAt: '2026-01-01',
}))
const data = { wallets, categories: buildDefaultCategories(), items: [] }
test.each([
  ['bensin lima puluh ribu pakai O C B C', 50000, 'OCBC', 'transport'],
  ['gaji satu setengah juta BCA', 1500000, 'BCA', 'salary'],
  ['gaji dua juta setengah BCA', 2500000, 'BCA', 'salary'],
  ['kopi Rp25.000,00 tunai', 25000, 'Tunai', 'food'],
  ['kopi 25,000 tunai', 25000, 'Tunai', 'food'],
  ['makan siang 25rb pake gopay', 25000, 'GoPay', 'food'],
  ['makan siang dua puluh lima ribu pakai GoPay', 25000, 'GoPay', 'food'],
  ['Makan siang, Rp. 25.000 pakai Go Pay.', 25000, 'GoPay', 'food'],
  ['Bensin seratus ribu pakai B C A.', 100000, 'BCA', 'transport'],
  ['bensin 100k bca', 100000, 'BCA', 'transport'],
  ['gaji 8jt mandiri', 8000000, 'Mandiri', 'salary'],
  ['gaji 1,5 juta mandiri', 1500000, 'Mandiri', 'salary'],
  ['bayar parkir lima ribu tunai', 5000, 'Tunai', 'transport'],
  ['kopi 2 gelas Rp18.000 tunai', 18000, 'Tunai', 'food'],
  ['kopi tanggal 15 Desember 2026 18rb tunai', 18000, 'Tunai', 'food'],
] as const)('reads %s', (text, amount, walletId, key) => {
  expect(parseNatural(text, data)).toMatchObject({ amount, walletId, categoryId: 'default-' + key })
})
test('keeps dates local, ignores archived wallets and asks about ambiguous names', () => {
  const options = { ...data, wallets: ['BCA Gaji', 'BCA Pribadi'].map((name) => ({ ...wallets[0], name })) }
  expect(parseNatural('kemarin beli kopi 18rb bca', options, '2026-01-01')).toMatchObject({
    date: '2025-12-31',
    walletId: undefined,
    ambiguous: true,
  })
  expect(
    parseNatural('kopi 5rb bca', { ...data, wallets: [{ ...wallets[0], archived: true }] }).walletId,
  ).toBeUndefined()
})
test.each([
  'kopi 5rb dan nasi 10rb',
  'kopi 0',
  'kopi 0,5',
  'kopi -5000',
  'kopi 999999999999jt',
  'kopi 31/02/2026 5rb',
])('rejects %s', (text) => {
  expect(() => parseNatural(text, data)).toThrow()
})
async function setup() {
  const store = createMemoryStore()
  for (const w of wallets) await store.wallets.create(w)
  const app = renderApp('/transactions/new', { store })
  const user = userEvent.setup()
  await screen.findByLabelText('Nominal')
  return { ...app, user }
}
test('speech transcript and typed text share an editable transfer with a linked fee', async () => {
  const { user, store } = await setup()
  const save = vi.spyOn(store.transactions, 'commit')
  await user.click(screen.getByText('Ketik transaksi'))
  await user.type(screen.getByLabelText('Ketik transaksi'), 'transfer BCA ke DANA 200 ribu admin 2.500')
  await user.click(screen.getByText('Isi formulir'))
  expect(screen.getByLabelText('Nominal')).toHaveValue('200,000')
  expect(screen.getByLabelText('Biaya admin')).toHaveValue('2,500')
  expect(save).not.toHaveBeenCalled()
  await user.click(screen.getByText('Simpan transaksi'))
  expect(save.mock.calls[0][1].put).toMatchObject([
    { walletId: 'BCA', toWalletId: 'DANA', amount: 200000 },
    { amount: 2500, categoryId: 'default-adminFee' },
  ])
})
test('quick add leaves the amount unfocused and preserves details when expanded', async () => {
  const { user, router } = await setup()
  await act(() => router.navigate('/transactions/new', { state: { action: 'income' } }))
  expect(screen.getByLabelText('Nominal')).not.toHaveFocus()
  await user.type(screen.getByLabelText('Nominal'), '15000')
  await user.click(screen.getByText('Detail lengkap'))
  expect(screen.getByLabelText('Nominal')).toHaveValue('15,000')
  expect(screen.getByRole('button', { name: 'Pemasukan' })).toHaveAttribute('aria-pressed', 'true')
})
