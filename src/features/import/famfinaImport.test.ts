import { buildDefaultCategories } from '@/data/defaults'
import { parseFamfinaRows, planFamfinaImport } from './famfinaImport'

const header = ['Tanggal', 'Jam', 'Rekening', 'Kategori', 'Judul', 'Jumlah', 'Jenis Transaksi']
const rows = [
  ['01/05/2023 - 31/05/2023'], ['Total Pengeluaran', null, -500000], header,
  ['25/05/2023', '10:05:00', 'Bank A', 'Gaji', 'Gaji', 1000000, 'PEMASUKAN'],
  ['25/05/2023', '14:00:00', 'Bank A → Bank B', 'Pindah Saldo', '-', 10000, 'PINDAH SALDO'],
  ['26/05/2023', '11:05:00', 'Bank A', 'Minuman', 'Air', -500000, 'PENGELUARAN'],
  ['27/05/2023', '23:48:36', 'Bank C', 'Koreksi Saldo', 'Koreksi', 60000, 'KOREKSI SALDO'],
]
const empty = { wallets: [], categories: buildDefaultCategories(), items: [] }

test('imports the Famfina layout, normalizes expenses and links both sides of a transfer', async () => {
  const plan = await planFamfinaImport(parseFamfinaRows(rows), empty)
  expect(plan.wallets.map(wallet => wallet.name)).toEqual(['Bank A', 'Bank B', 'Bank C'])
  expect(plan.categories.map(category => category.name)).toEqual(['Minuman', 'Koreksi Saldo'])
  expect(plan.transactions).toMatchObject([
    { type: 'income', amount: 1000000, date: '2023-05-25', categoryId: 'default-salary' },
    { type: 'transfer', amount: 10000, walletId: plan.wallets[0].id, toWalletId: plan.wallets[1].id, note: '' },
    { type: 'expense', amount: 500000, note: 'Air' },
    { type: 'income', amount: 60000 },
  ])
  expect(plan.balanceError).toBeNull()
})

test('flags malformed rows by Excel row number and blocks negative balances', async () => {
  const badDate = ['31/02/2023', ...rows[3].slice(1)]
  expect(() => parseFamfinaRows([header, badDate])).toThrow('rowDate')
  const plan = await planFamfinaImport(parseFamfinaRows([header, rows[5]]), empty)
  expect(plan.balanceError).toEqual({ wallet: 'Bank A', date: '2023-05-26' })
})

test('keeps identical rows within an export and skips them when re-imported', async () => {
  const data = parseFamfinaRows([...rows, rows[3]])
  const plan = await planFamfinaImport(data, empty)
  expect(new Set(plan.transactions.map(item => item.id)).size).toBe(5)
  const again = await planFamfinaImport(data, { ...empty, wallets: plan.wallets, items: plan.transactions })
  expect(again.transactions).toEqual([])
  expect(again.skipped).toBe(5)
})
