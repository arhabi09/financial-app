import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { registerBackButton } from '@/app/backButton'
import { routes } from '@/app/router'
import { AuthProvider } from '@/auth/AuthProvider'
import { createFirebaseAuth } from '@/auth/firebaseAuth'
import { getFirebase } from '@/data/firebase/app'
import { createFirestoreStore } from '@/data/firestore/firestoreStore'
import type { DataStore } from '@/data/store'
import { applyLocalPrefs, applyTheme, readLocalPrefs } from '@/features/settings/useSettings'
import './index.css'

// Device copy of language/theme; the signed-in profile replaces it after login (SessionGate).
await applyLocalPrefs()

// Keep "follow system" in sync when the OS theme changes while the app is open.
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (readLocalPrefs().theme === 'system') applyTheme('system')
})

const firebase = getFirebase()
const authService = createFirebaseAuth(firebase.auth)
const makeStore = (uid: string): DataStore => createFirestoreStore(firebase.db, uid)

const router = createBrowserRouter(routes)
registerBackButton(router)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider service={authService} makeStore={makeStore}>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
)
