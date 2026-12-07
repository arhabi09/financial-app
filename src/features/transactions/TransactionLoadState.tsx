import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

export function TransactionLoadState({ failed, retry }: { failed: boolean; retry: () => void }) {
  const { t } = useTranslation()
  if (!failed) return <p role="status" className="text-muted-foreground">{t('manage.loading')}</p>
  return <div className="space-y-2">
    <p role="alert" className="text-destructive">{t('manage.readFailed')}</p>
    <Button type="button" variant="outline" onClick={retry}>{t('common.retry')}</Button>
  </div>
}
