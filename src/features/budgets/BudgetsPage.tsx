import { useTranslation } from 'react-i18next'

export function BudgetsPage() {
  const { t } = useTranslation()
  return (
    <section className="p-4">
      <h1 className="text-2xl font-semibold">{t('page.budgets')}</h1>
    </section>
  )
}
