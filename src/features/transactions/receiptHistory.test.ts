import { buildDefaultCategories } from '@/data/defaults'
import type { Transaction, Wallet } from '@/data/types'
import { suggestFromHistory, walletForPayment } from './receiptHistory'

const categories = buildDefaultCategories()
const wallet = (id: string, name: string, type: Wallet['type'] = 'ewallet', archived = false): Wallet => ({
  id, name, type, archived, initialBalance: 0, icon: 'wallet', color: '#000000', createdAt: '2026-01-01T00:00:00.000Z',
})
const wallets = [wallet('cash', 'Dompet Tunai', 'cash'), wallet('gopay', 'GoPay'), wallet('bca', 'BCA Tahapan', 'bank')]
let sequence = 0
const expense = (note: string, categoryId: string, walletId: string, date: string): Transaction => ({
  id: 'tx' + ++sequence, type: 'expense', amount: 10000, walletId, categoryId, date, note,
  createdAt: date + 'T00:00:00.000Z', updatedAt: date + 'T00:00:00.000Z',
})

test('matches the wallet named after the receipt payment method', () => {
  expect(walletForPayment('gopay', wallets)).toBe('gopay')
  expect(walletForPayment('bca', wallets)).toBe('bca')
  expect(walletForPayment('cash', wallets)).toBe('cash')
  expect(walletForPayment('ovo', wallets)).toBeUndefined()
  expect(walletForPayment('gopay', [...wallets, wallet('gopay2', 'GoPay Later')])).toBeUndefined()
  expect(walletForPayment('gopay', [wallet('old', 'GoPay', 'ewallet', true)])).toBeUndefined()
})

test('suggests the category and wallet used most often for the same merchant', () => {
  const transactions = [
    expense('MR.DIY', 'default-shopping', 'cash', '2026-11-01'),
    expense('MR.DIY', 'household', 'gopay', '2026-11-20'),
    expense('MR.DIY', 'household', 'gopay', '2026-12-01'),
    expense('Indomaret', 'default-food', 'bca', '2026-12-05'),
  ]
  const household = { ...categories[0], id: 'household', nameKey: undefined, name: 'Rumah Tangga' }
  expect(suggestFromHistory('MR.DIY', { transactions, categories: [...categories, household], wallets }))
    .toEqual({ categoryId: 'household', walletId: 'gopay' })
})

test('prefers the most recent choice on a tie and ignores archived or unrelated history', () => {
  const transactions = [
    expense('Beli kabel di MR DIY', 'default-shopping', 'cash', '2026-10-01'),
    expense('mr.diy', 'default-bills', 'bca', '2026-12-01'),
    expense('MR.DIYSTORE', 'default-health', 'gopay', '2026-12-08'),
  ]
  expect(suggestFromHistory('MR.DIY', { transactions, categories, wallets }))
    .toEqual({ categoryId: 'default-bills', walletId: 'bca' })
  const archived = categories.map(item => item.id === 'default-bills' ? { ...item, archived: true } : item)
  expect(suggestFromHistory('MR.DIY', { transactions, categories: archived, wallets }).categoryId).toBe('default-shopping')
  expect(suggestFromHistory(undefined, { transactions, categories, wallets })).toEqual({})
})

test('reads the shop from a scanned note but not from the goods listed after it', () => {
  const transactions = [
    expense('MR.DIY: WIPER BLADE SET, ABC ALK AA', 'default-shopping', 'gopay', '2026-12-01'),
    expense('Alfamart: AQUA 600ML, CHITATO 68G', 'default-food', 'cash', '2026-12-02'),
  ]
  expect(suggestFromHistory('MR.DIY', { transactions, categories, wallets })).toEqual({ categoryId: 'default-shopping', walletId: 'gopay' })
  expect(suggestFromHistory('Aqua', { transactions, categories, wallets })).toEqual({ categoryId: undefined, walletId: undefined })
})
