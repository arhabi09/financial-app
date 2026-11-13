import { useTranslation } from 'react-i18next'

export function MorePage() {
  const { t } = useTranslation()
  return (
    <section className="p-4">
      <h1 className="text-2xl font-semibold">{t('page.more')}</h1>
    </section>
  )
}
