import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { readReceiptPrivateWords, saveReceiptPrivateWords } from './receiptPrivacy'

export function ReceiptPrivacySettings({ uid }: { uid: string }) {
  const { t } = useTranslation()
  const id = useId()
  const [words, setWords] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<'saved' | 'saveError' | 'unavailable'>()
  useEffect(() => {
    let current = true
    void readReceiptPrivateWords(uid).then(
      list => { if (current) setWords(list.join('\n')) },
      () => { if (current) setStatus('unavailable') },
    )
    return () => { current = false }
  }, [uid])

  async function save() {
    if (words === undefined || saving) return
    setSaving(true)
    try {
      await saveReceiptPrivateWords(uid, words)
      setStatus('saved')
    } catch {
      setStatus('saveError')
    } finally {
      setSaving(false)
    }
  }

  return <section className="space-y-2 rounded-2xl border bg-card p-3">
    <Label htmlFor={id} className="font-bold">{t('receipt.privacy.privateWords')}</Label>
    <p id={id + '-hint'} className="text-sm text-muted-foreground">{t('receipt.privacy.privateWordsHint')}</p>
    <textarea id={id} rows={3} maxLength={2000} aria-describedby={id + '-hint'} autoComplete="off"
      autoCapitalize="off" spellCheck={false} value={words ?? ''} disabled={words === undefined || saving}
      className="w-full rounded-xl border bg-background px-3 py-2 text-base"
      onChange={event => {
        setWords(event.target.value)
        setStatus(undefined)
      }} />
    <Button type="button" variant="outline" className="min-h-11" disabled={words === undefined || saving}
      onClick={() => void save()}>{t('manage.save')}</Button>
    {status && <p role={status === 'saved' ? 'status' : 'alert'} className="text-sm">{t('receipt.privacy.' + status)}</p>}
  </section>
}
