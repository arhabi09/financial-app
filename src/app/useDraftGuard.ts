import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router'
import { useTranslation } from 'react-i18next'

// One guard per routed editor. A successful save can navigate before React renders again.
export function useDraftGuard(values: unknown) {
  const { t } = useTranslation()
  const snapshot = JSON.stringify(values)
  const [initial] = useState(snapshot)
  const released = useRef(false)
  const dirty = snapshot !== initial
  useBlocker(({ nextLocation }) =>
    dirty && !released.current && nextLocation.pathname !== '/login' && !window.confirm(t('ux.discard')))
  useEffect(() => {
    if (!dirty) return
    function beforeUnload(event: BeforeUnloadEvent) {
      if (released.current) return
      event.preventDefault()
      event.returnValue = true
    }
    function beforeExit(event: Event) {
      if (!released.current && !window.confirm(t('ux.discard'))) event.preventDefault()
    }
    window.addEventListener('beforeunload', beforeUnload)
    window.addEventListener('kantong-exit', beforeExit)
    return () => {
      window.removeEventListener('beforeunload', beforeUnload)
      window.removeEventListener('kantong-exit', beforeExit)
    }
  }, [dirty, t])
  return () => { released.current = true }
}
