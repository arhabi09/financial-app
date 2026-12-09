import type { TFunction } from 'i18next'
import { getCategoryName } from '@/data/categoryName'
import type { Category, RecurringRule, Wallet } from '@/data/types'

/** "Bulanan" for every period, "Setiap 2 bulan" otherwise. */
export function describeFrequency(rule: Pick<RecurringRule, 'frequency' | 'interval'>, t: TFunction) {
  return rule.interval === 1
    ? t(`recurring.frequencies.${rule.frequency}`)
    : t(`recurring.every.${rule.frequency}`, { count: rule.interval })
}

/** The rule's note, or what it pays for when the note is empty. */
export function ruleName(rule: RecurringRule, wallets: Wallet[], categories: Category[], t: TFunction) {
  if (rule.note) return rule.note
  if (rule.type === 'transfer') {
    const target = wallets.find(wallet => wallet.id === rule.toWalletId)
    return target ? t('recurring.transferTo', { wallet: target.name }) : t('transactions.types.transfer')
  }
  const category = categories.find(entry => entry.id === rule.categoryId)
  return category ? getCategoryName(category, t) : t(`transactions.types.${rule.type}`)
}
