import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import type { createBrowserRouter } from 'react-router'

type AppRouter = Pick<ReturnType<typeof createBrowserRouter>, 'state' | 'navigate'>

/** Android back: leave the app from the home screen or when there is no history, else go back. */
export function decideBack(path: string, canGoBack: boolean): 'exit' | 'back' {
  return path === '/' || path === '/transactions' || !canGoBack ? 'exit' : 'back'
}

/** Wire the Android hardware back button to the router. No-op on the web. */
export function registerBackButton(router: AppRouter): void {
  if (!Capacitor.isNativePlatform()) return
  void App.addListener('backButton', ({ canGoBack }) => {
    const dialogs = document.querySelectorAll(
      '[role="alertdialog"][data-state="open"], [role="dialog"][data-state="open"]',
    )
    const topDialog = dialogs[dialogs.length - 1]
    if (topDialog) {
      topDialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      return
    }
    if (decideBack(router.state.location.pathname + router.state.location.search, canGoBack) === 'exit') {
      if (window.dispatchEvent(new Event('kantong-exit', { cancelable: true }))) void App.exitApp()
    } else {
      void router.navigate(-1)
    }
  })
}
