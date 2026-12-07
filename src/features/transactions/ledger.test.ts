import type { Transaction, Wallet } from '@/data/types'
import { checkBalances, transactionChange } from './ledger'

const wallet = (id: string, initialBalance = 0): Wallet => ({
  id, initialBalance, name: id, type: 'cash', icon: 'wallet', color: '#123456',
  archived: false, createdAt: '2026-01-01',
})
const income: Transaction = {
  id: 'income', type: 'income', amount: 100, walletId: 'a', categoryId: 'salary',
  date: '2026-01-01', createdAt: '2026-01-01', updatedAt: '2026-01-01', note: '',
}
const transfer: Transaction = {
  ...income, id: 'transfer', type: 'transfer', walletId: 'a', toWalletId: 'b',
  date: '2026-01-02', categoryId: undefined, amount: 80,
}

test('checks amount and transfer fee against the source balance', () => {
  const change = transactionChange(transfer, 30, [])
  expect(change.put).toHaveLength(2)
  expect(change.put[1]).toMatchObject({ amount: 30, linkedTransferId: 'transfer', walletId: 'a' })
  expect(checkBalances([wallet('a'), wallet('b')], [income], change)).toMatchObject({ walletId: 'a', available: 100n })
})

test('rejects deleting a past income that funded a later transfer', () => {
  expect(checkBalances([wallet('a'), wallet('b')], [income, transfer], {
    put: [], remove: [income.id],
  })).toMatchObject({ walletId: 'a', date: '2026-01-02' })
})

test('editing a transfer can remove its linked fee without removing the transfer', () => {
  const old = transactionChange(transfer, 10, []).put
  expect(transactionChange(transfer, 0, old)).toEqual({
    put: [transfer], remove: [old[1].id],
  })
})
