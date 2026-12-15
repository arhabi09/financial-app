import { buildDefaultCategories } from '@/data/defaults'
import type { Transaction } from '@/data/types'
import { bankPlan, bankRows, detectHeader, mapColumns, readBankFile } from './bank'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryStore } from '@/data/memory/memoryStore'
import { renderApp } from '@/test/renderApp'

const wallets = ['BCA', 'GoPay'].map((name) => ({
  name,
  id: name,
  type: 'bank' as const,
  archived: false,
  initialBalance: 500000,
  icon: 'wallet',
  color: '#333333',
  createdAt: '2026-01-01',
}))
const data = {
  wallets,
  items: [] as Transaction[],
  categories: buildDefaultCategories(),
  revision: null,
  pendingIds: new Set<string>(),
}
const header = ['Tanggal', 'Deskripsi', 'Debit', 'Kredit', 'Saldo', 'Ref']
const sample = [
  header,
  ['12/12/2026', 'QRIS Indomaret', '85.000,00', '', '', 'X1'],
  ['12/12/2026', 'Top up GoPay', 200000, ''],
  ['12/12/2026', 'Kopi Kenangan', 25000, ''],
  ['12/12/2026', 'Biaya admin rekening', 15000, '', 175000],
]
const read = (sheet: unknown[][], key = 'file') =>
  bankRows(sheet, 0, mapColumns(header), 'BCA', key, 'a', false, false)
test('matches a manual purchase, excludes the transfer from expenses, and skips an identical retry', async () => {
  const rows = await read(sample)
  const coffee: Transaction = {
    id: 'coffee',
    type: 'expense',
    amount: 25000,
    date: '2026-12-12',
    walletId: 'BCA',
    note: 'Kopi Kenangan',
    createdAt: '',
    updatedAt: '',
  }
  const plan = bankPlan(
    rows,
    'BCA',
    { ...data, items: [coffee] },
    { 3: { action: 'transfer', other: 'GoPay' }, 4: { action: 'match:coffee' } },
  )
  expect(plan.blocked).toBe(false)
  expect(plan.outgoing).toBe(300000n)
  expect(plan.difference).toBe(0n)
  expect(plan.transactions.filter((x) => x.type === 'expense').reduce((sum, x) => sum + x.amount, 0)).toBe(100000)
  const saved = { ...data, items: [coffee, ...plan.transactions] }
  const retry = bankPlan(rows, 'BCA', saved, { 4: { action: 'match:coffee' } })
  expect(retry.transactions).toHaveLength(0)
  expect(bankPlan(await read(sample, 'another'), 'BCA', saved, {}).review[0].status).toBe('duplicate')
  const other = await bankRows(
    [header, ['12/12/2026', 'Top up', '', 200000]],
    0,
    mapColumns(header),
    'GoPay',
    'g',
    'g',
    false,
    false,
  )
  expect(bankPlan(other, 'GoPay', saved, {}).review[0].candidates[0].type).toBe('transfer')
})
test('allows two real purchases but only one match per existing entry', async () => {
  const rows = await read([header, sample[3], sample[3]])
  const plan = bankPlan(rows, 'BCA', data, {})
  expect(new Set(plan.transactions.map((x) => x.id)).size).toBe(2)
  const x = { ...plan.transactions[0], id: 'x' }
  expect(
    bankPlan(rows, 'BCA', { ...data, items: [x] }, { 2: { action: 'match:x' }, 3: { action: 'match:x' } }).blocked,
  ).toBe(true)
})
test('rejects invalid days, simultaneous debits and credits, and negative historical balances', async () => {
  const rows = await read([
    header,
    ['31/02/2026', 'Kopi', 25000, 0],
    ['11/02/2026', 'Kopi', 5, 5],
    ['11/02/2026', 'Kopi', 500001, 0],
  ])
  const plan = bankPlan(rows, 'BCA', data, {})
  expect(plan.review.map((x) => x.status)).toEqual(['invalid', 'invalid', 'new'])
  expect(plan.shortage).toBe(1n)
})
test('handles a preamble, signed numbers, quoted CSV and masked account numbers', async () => {
  const file = new File(
    ['Statement\nDate,Description,Amount\n2026-12-12,"Kopi, 1234567890","-25,000.00"'],
    's.csv',
  )
  const book = await readBankFile(file)
  const sheet = await book.read('CSV')
  expect(detectHeader(sheet)).toBe(1)
  const rows = await bankRows(sheet, 1, mapColumns(sheet[1]), 'BCA', book.hash, 'CSV', false, true)
  expect(rows[0]).toMatchObject({ note: 'Kopi, ••••', value: -25000 })
})
test('requires review and explicit confirmation before appending a CSV', async () => {
  const store = createMemoryStore()
  await store.wallets.create(wallets[0])
  const save = vi.spyOn(store, 'importTransactions')
  const user = userEvent.setup()
  renderApp('/more/import', { store })
  await user.click(await screen.findByText('Mutasi bank'))
  await user.click(await screen.findByLabelText('Pilih dompet'))
  await user.click(screen.getByRole('button', { name: 'BCA' }))
  await user.upload(
    screen.getByLabelText('Mutasi bank'),
    new File(['Tanggal;Deskripsi;Nominal\n11/02/2026;Kopi;-25000'], 'test.csv'),
  )
  await user.click(await screen.findByText('Tinjau transaksi'))
  const confirm = await screen.findByText('Simpan 1 transaksi')
  expect(save).not.toHaveBeenCalled()
  await user.click(confirm)
  expect(await screen.findByText('Lihat semua')).toBeInTheDocument()
  expect(save).toHaveBeenCalledTimes(1)
})
test('converts the opposite side only when explicitly paired, keeping its ID', async () => {
  const rows = await read([header, sample[2]])
  const prior: Transaction = {
    id: 'credit',
    type: 'income',
    walletId: 'GoPay',
    date: '2026-12-12',
    amount: 200000,
    categoryId: 'default-otherIncome',
    note: 'Top up',
    createdAt: '',
    updatedAt: '',
  }
  const current = { ...data, items: [prior] }
  expect(bankPlan(rows, 'BCA', current, {}).blocked).toBe(true)
  const plan = bankPlan(rows, 'BCA', current, { 2: { action: 'pair:credit' } })
  expect(plan.transactions).toMatchObject([
    { type: 'transfer', id: 'credit', walletId: 'BCA', toWalletId: 'GoPay', amount: 200000 },
  ])
  expect(plan.transactions[0].categoryId).toBeUndefined()
})
test('a debit including a fee matches a linked transfer in another export', async () => {
  const rows = await read([header, ['12/12/2026', 'Transfer', 202500, 0]])
  const plan = bankPlan(rows, 'BCA', data, { 2: { action: 'transfer', other: 'GoPay', fee: '2500' } })
  expect(plan.transactions.map((x) => x.amount)).toEqual([200000, 2500])
  const other = await read([header, ['12/12/2026', 'Transfer', 202500, 0]], 'other')
  expect(bankPlan(other, 'BCA', { ...data, items: plan.transactions }, {}).review[0].status).toBe('similar')
})
