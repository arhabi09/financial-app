import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { useAuth } from '@/auth/AuthProvider'
import { useStore } from '@/data/StoreProvider'
import type { Transaction } from '@/data/types'
import { localToday } from '@/lib/date'
import { formatRupiah } from '@/lib/money'
import { quickNative, type Shortcut } from './quickNative'

const key = (uid: string) => 'kantong:widget:' + uid

export function WidgetSetting({ uid }: { uid: string }) {
  const { t } = useTranslation()
  const [hidden, setHidden] = useState(() => localStorage.getItem(key(uid)) !== 'show')
  return (
    <label className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-4 text-sm font-medium">
      {t('quick.hide')}
      <input
        type="checkbox"
        role="switch"
        checked={hidden}
        className="size-5 accent-primary"
        onChange={(e) => {
          localStorage.setItem(key(uid), e.target.checked ? 'hide' : 'show')
          setHidden(e.target.checked)
          window.dispatchEvent(new Event('widget-settings'))
        }}
      />
    </label>
  )
}

export function QuickAndroid() {
  const { user } = useAuth()
  const uid = user!.uid
  const store = useStore()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const english = i18n.language === 'en'
  const open = useEffectEvent((action: Shortcut) => {
    const editor = /^\/transactions\/(new|.+\/edit)$/.test(location.pathname)
    if ((editor || location.pathname === '/more/import') && !window.confirm(t('quick.replace'))) return
    navigate('/transactions/new', { replace: editor, state: { action } })
  })
  useEffect(() => {
    let live = true
    async function take() {
      if (!live) return
      const { action } = await quickNative.take()
      if (live && action) open(action)
    }
    const listener = quickNative.addListener('shortcut', take)
    void listener.then(take).catch(() => {})
    return () => {
      live = false
      void listener.then((handle) => handle.remove()).catch(() => {})
    }
  }, [])
  useEffect(() => {
    let items: Transaction[] | undefined
    let date = ''
    function update() {
      date = localToday()
      const show = items && localStorage.getItem(key(uid)) === 'show'
      const amount = show
        ? items!.reduce(
            (sum, x) =>
              x.date === date && x.type === 'expense' && !x.balanceAdjustment ? sum + BigInt(x.amount) : sum,
            0n,
          )
        : undefined
      void quickNative
        .widget({ date, english, total: amount === undefined ? undefined : formatRupiah(amount) })
        .catch(() => {})
    }
    update()
    const off = store.transactions.subscribe(
      (rows) => {
        items = rows
        update()
      },
      () => {
        items = undefined
        update()
      },
    )
    const timer = setInterval(() => {
      if (date !== localToday()) update()
    }, 30000)
    window.addEventListener('widget-settings', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      off()
      clearInterval(timer)
      window.removeEventListener('widget-settings', update)
      document.removeEventListener('visibilitychange', update)
      void quickNative.widget({}).catch(() => {})
    }
  }, [uid, store, english])
  return null
}
