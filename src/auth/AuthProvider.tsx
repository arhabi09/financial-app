import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router'
import { StoreProvider } from '@/data/StoreProvider'
import type { DataStore } from '@/data/store'
import type { AuthService, AuthUser } from './authService'
import { SessionGate } from './SessionGate'

type AuthStatus = 'loading' | 'signed-in' | 'signed-out'

interface AuthContextValue {
  user: AuthUser | null
  status: AuthStatus
  register: AuthService['register']
  signIn: AuthService['signIn']
  signInWithGoogle: AuthService['signInWithGoogle']
  linkGoogle: AuthService['linkGoogle']
  signOut: AuthService['signOut']
  sendPasswordReset: AuthService['sendPasswordReset']
  makeStore: (uid: string) => DataStore
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({
  service,
  makeStore,
  children,
}: {
  service: AuthService
  makeStore: (uid: string) => DataStore
  children: ReactNode
}) {
  const [state, setState] = useState<{ user: AuthUser | null; status: AuthStatus }>({
    user: null,
    status: 'loading',
  })

  useEffect(
    () =>
      service.subscribe((user) => setState({ user, status: user ? 'signed-in' : 'signed-out' })),
    [service],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      register: (email, password) => service.register(email, password),
      signIn: (email, password) => service.signIn(email, password),
      signInWithGoogle: () => service.signInWithGoogle(),
      linkGoogle: () => service.linkGoogle(),
      signOut: () => service.signOut(),
      sendPasswordReset: (email) => service.sendPasswordReset(email),
      makeStore,
    }),
    [state, service, makeStore],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

export function FullScreenSpinner() {
  return (
    <div className="flex min-h-dvh items-center justify-center" role="status" aria-label="Loading">
      <div className="size-8 animate-spin rounded-full border-4 border-muted border-t-primary" />
    </div>
  )
}

/** Route guard: shows a spinner while the session loads, sends signed-out users to /login. */
export function RequireAuth() {
  const { user, status, makeStore } = useAuth()
  const uid = user?.uid
  const store = useMemo(() => (uid ? makeStore(uid) : null), [uid, makeStore])
  if (status === 'loading') return <FullScreenSpinner />
  if (!user || !store) return <Navigate to="/login" replace />
  return (
    <StoreProvider key={uid} store={store}>
      <SessionGate>
        <Outlet />
      </SessionGate>
    </StoreProvider>
  )
}
