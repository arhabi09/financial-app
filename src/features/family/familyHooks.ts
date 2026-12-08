import { useEffect, useRef, useState } from 'react'
import { FamilyError } from './familyRepository'

export function useFamilyList<T>(listen: (next: (items: T[] | null) => void, fail: (error: Error) => void) => () => void) {
  const [items, setItems] = useState<T[] | null>(null)
  const [failure, setFailure] = useState<Error | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [disconnected, setDisconnected] = useState(() => !navigator.onLine)
  useEffect(() => {
    let confirmed = false
    const off = listen(next => {
      if (next) confirmed = true
      setItems(next)
      setDisconnected(!next && (confirmed || !navigator.onLine))
    }, setFailure)
    function loseConnection() {
      setItems(null)
      setDisconnected(true)
    }
    function reconnect() {
      setFailure(null)
      setAttempt(value => value + 1)
    }
    window.addEventListener('offline', loseConnection)
    window.addEventListener('online', reconnect)
    return () => {
      off()
      window.removeEventListener('offline', loseConnection)
      window.removeEventListener('online', reconnect)
    }
  }, [listen, attempt])
  return {
    items, disconnected, failed: !!failure,
    denied: failure !== null && 'code' in failure && failure.code === 'permission-denied',
    retry() {
      setItems(null)
      setFailure(null)
      setAttempt(value => value + 1)
    },
  }
}

export function useFamilyAction() {
  const active = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function run(action: () => Promise<void>, success = '') {
    if (active.current) return
    setError('')
    setNotice('')
    if (!navigator.onLine) {
      setError('family.errors.offline')
      return
    }
    active.current = true
    setBusy(true)
    try {
      await action()
      setNotice(success)
    } catch (cause) {
      const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : null
      setError(cause instanceof FamilyError ? `family.errors.${cause.code}`
        : code === 'permission-denied' ? 'family.errors.permission'
        : code === 'unavailable' ? 'family.errors.offline'
        : code === 'auth/too-many-requests' ? 'auth.error.tooManyRequests'
        : code === 'auth/network-request-failed' ? 'family.errors.offline'
        : 'family.errors.generic')
    } finally {
      active.current = false
      setBusy(false)
    }
  }
  return { busy, error, notice, run }
}
