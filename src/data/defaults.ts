import type { Category, CategoryType } from './types'

/** Default categories; display names live in the locale files under `category.*`. */
export const DEFAULT_CATEGORIES: Array<{
  nameKey: string
  type: CategoryType
  icon: string
  color: string
}> = [
  { nameKey: 'category.food', type: 'expense', icon: 'utensils', color: '#f97316' },
  { nameKey: 'category.transport', type: 'expense', icon: 'car', color: '#3b82f6' },
  { nameKey: 'category.shopping', type: 'expense', icon: 'shopping-bag', color: '#ec4899' },
  { nameKey: 'category.bills', type: 'expense', icon: 'receipt', color: '#eab308' },
  { nameKey: 'category.entertainment', type: 'expense', icon: 'clapperboard', color: '#8b5cf6' },
  { nameKey: 'category.health', type: 'expense', icon: 'heart-pulse', color: '#ef4444' },
  { nameKey: 'category.education', type: 'expense', icon: 'graduation-cap', color: '#14b8a6' },
  { nameKey: 'category.adminFee', type: 'expense', icon: 'landmark', color: '#64748b' },
  { nameKey: 'category.otherExpense', type: 'expense', icon: 'ellipsis', color: '#78716c' },
  { nameKey: 'category.salary', type: 'income', icon: 'briefcase', color: '#22c55e' },
  { nameKey: 'category.bonus', type: 'income', icon: 'gift', color: '#10b981' },
  { nameKey: 'category.gift', type: 'income', icon: 'hand-heart', color: '#06b6d4' },
  { nameKey: 'category.otherIncome', type: 'income', icon: 'ellipsis', color: '#84cc16' },
]

/**
 * Default categories with fixed ids (`default-food`, …) so seeding from two devices
 * at once can never create duplicates.
 */
export function buildDefaultCategories(now = new Date().toISOString()): Category[] {
  return DEFAULT_CATEGORIES.map((c) => {
    const key = c.nameKey.replace('category.', '')
    return {
      ...c,
      id: `default-${key}`,
      // Fallback only; the display name comes from nameKey.
      name: key,
      archived: false,
      createdAt: now,
    }
  })
}
