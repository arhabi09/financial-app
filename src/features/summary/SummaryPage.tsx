import { useTranslation } from 'react-i18next'

export function SummaryPage() {
  const { t } = useTranslation()
  return (
    <section className="p-4">
      <h1 className="text-2xl font-semibold">{t('page.summary')}</h1>
    </section>
  )
}
