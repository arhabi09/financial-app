import { AuthError, type AuthErrorCode, type AuthService, type AuthUser } from './authService'

/** In-memory AuthService for tests: optional signed-in user, optional forced error. */
export function createFakeAuth(
  opts: { user?: AuthUser | null; failWith?: AuthErrorCode } = {},
): AuthService & { resetRequests: string[] } {
  let user = opts.user ?? null
  const listeners = new Set<(u: AuthUser | null) => void>()
  const emit = () => listeners.forEach((l) => l(user))
  const resetRequests: string[] = []
  return {
    resetRequests,
    subscribe(onChange) {
      listeners.add(onChange)
      onChange(user)
      return () => listeners.delete(onChange)
    },
    async register(email) {
      if (opts.failWith) throw new AuthError(opts.failWith)
      user = { uid: 'test-uid', email }
      emit()
    },
    async signIn(email) {
      if (opts.failWith) throw new AuthError(opts.failWith)
      user = { uid: 'test-uid', email }
      emit()
    },
    async signInWithGoogle() {
      if (opts.failWith) throw new AuthError(opts.failWith)
      user = { uid: 'test-uid', email: 'google@example.com', googleLinked: true }
      emit()
    },
    async linkGoogle() {
      if (opts.failWith) throw new AuthError(opts.failWith)
      if (!user) throw new AuthError('unknown')
      user = { ...user, googleLinked: true }
      emit()
    },
    async signOut() {
      user = null
      emit()
    },
    async sendPasswordReset(email) {
      if (opts.failWith) throw new AuthError(opts.failWith)
      resetRequests.push(email)
    },
  }
}
