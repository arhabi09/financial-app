import type { TFunction } from 'i18next'
import { db } from './db'
import type { Category } from './types'

/** Default categories follow the active language; user-named ones are shown as typed. */
export function getCategoryName(cat: Category, t: TFunction): string {
  return cat.nameKey ? t(cat.nameKey) : cat.name
}

/** Rename a category; drops its i18n key so the custom name sticks in every language. */
export async function renameCategory(id: string, name: string): Promise<void> {
  await db.categories.update(id, { name, nameKey: undefined })
}
