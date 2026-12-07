import { useEffect, useState } from 'react'
import { localToday } from './date'

export function useLocalToday() {
  const [today, setToday] = useState(localToday)
  useEffect(() => {
    let timer: number
    function refresh() {
      window.clearTimeout(timer)
      setToday(localToday())
      const midnight = new Date()
      midnight.setHours(24, 0, 0, 0)
      timer = window.setTimeout(refresh, midnight.getTime() - Date.now())
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return today
}
