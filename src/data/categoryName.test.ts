import { i18n } from '@/i18n'
import { getCategoryName } from './categoryName'
import type { Category } from './types'

const base: Category = {
  id: 'default-food',
  name: 'food',
  nameKey: 'category.food',
  type: 'expense',
  icon: 'utensils',
  color: '#f97316',
  archived: false,
  createdAt: '2026-11-13T00:00:00.000Z',
}

test('default category follows active language', async () => {
  expect(getCategoryName(base, i18n.t)).toBe('Makanan & Minuman')
  await i18n.changeLanguage('en')
  expect(getCategoryName(base, i18n.t)).toBe('Food & Drinks')
})

test('custom name is shown as typed', () => {
  const { nameKey: _drop, ...custom } = base
  expect(getCategoryName({ ...custom, name: 'Jajan' }, i18n.t)).toBe('Jajan')
})
