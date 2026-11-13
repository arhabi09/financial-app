import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { registerBackButton } from '@/app/backButton'
import { routes } from '@/app/router'
import { applyTheme, loadSettings } from '@/features/settings/useSettings'
import { initI18n } from '@/i18n'
import './index.css'

const settings = await loadSettings()
await initI18n(settings.language)
applyTheme(settings.theme)

// Keep "follow system" in sync when the OS theme changes while the app is open.
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', async () => {
  const { theme } = await loadSettings()
  if (theme === 'system') applyTheme('system')
})

const router = createBrowserRouter(routes)
registerBackButton(router)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
