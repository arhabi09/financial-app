import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'

/** Return to the existing list history entry, including on Android Back. */
export function useEditorNavigation(parent: string, editing: boolean) {
  const navigate = useNavigate()
  const { key, state } = useLocation()
  const previousScroll = useRef<number | null>(null)
  const activeKey = useRef<string | null>(null)

  useLayoutEffect(() => {
    activeKey.current = key
    const root = document.scrollingElement ?? document.documentElement
    if (editing) root.scrollTop = 0
    if (!editing && previousScroll.current !== null) {
      root.scrollTop = previousScroll.current
      previousScroll.current = null
    }
    return () => { activeKey.current = null }
  }, [editing, key])

  function open(path: string) {
    previousScroll.current = (document.scrollingElement ?? document.documentElement).scrollTop
    void navigate(path, { state: { editorParent: parent } })
  }

  function close() {
    // A pending save may finish after the user has already gone back.
    if (activeKey.current !== key) return
    if (state?.editorParent === parent) void navigate(-1)
    else void navigate(parent, { replace: true })
  }

  return { open, close }
}
