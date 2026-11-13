import { i18n } from '@/i18n'
import { getCategoryName, renameCategory } from './categoryName'
import { db } from './db'
import { loadSettings } from '@/features/settings/useSettings'

beforeEach(async () => {
  db.close()
  await db.delete()
  await db.open()
})

test('seeds 13 default categories on first open', async () => {
  const cats = await db.categories.toArray()
  expect(cats).toHaveLength(13)
  expect(cats.filter((c) => c.type === 'expense')).toHaveLength(9)
  expect(cats.filter((c) => c.type === 'income')).toHaveLength(4)
  expect(cats.every((c) => c.nameKey?.startsWith('category.') && !c.archived)).toBe(true)
})

test('reopening does not duplicate categories', async () => {
  db.close()
  await db.open()
  expect(await db.categories.count()).toBe(13)
})

test('getCategoryName follows active language', async () => {
  const food = (await db.categories.toArray()).find((c) => c.nameKey === 'category.food')!
  expect(getCategoryName(food, i18n.t)).toBe('Makanan & Minuman')
  await i18n.changeLanguage('en')
  expect(getCategoryName(food, i18n.t)).toBe('Food & Drinks')
})

test('renamed category keeps custom name in both languages', async () => {
  const food = (await db.categories.toArray()).find((c) => c.nameKey === 'category.food')!
  await renameCategory(food.id, 'Jajan')
  const renamed = (await db.categories.get(food.id))!
  expect(renamed.nameKey).toBeUndefined()
  expect(getCategoryName(renamed, i18n.t)).toBe('Jajan')
  await i18n.changeLanguage('en')
  expect(getCategoryName(renamed, i18n.t)).toBe('Jajan')
})

test('loadSettings returns defaults when empty', async () => {
  expect(await loadSettings()).toEqual({ key: 'app', language: 'id', theme: 'system' })
})
