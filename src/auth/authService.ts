import type { Unsubscribe } from '@/data/store'

export interface AuthUser {
  uid: string
  email: string
  googleLinked?: boolean
}

export type AuthErrorCode = 'invalid-credentials' | 'network' | 'too-many-requests' | 'email-in-use' | 'weak-password' | 'registration-disabled' | 'unknown'
  | 'google-cancelled' | 'google-unavailable' | 'google-popup-blocked'
  | 'google-link-required' | 'google-in-use' | 'google-no-account'

export class AuthError extends Error {
  readonly code: AuthErrorCode
  constructor(code: AuthErrorCode, message: string = code) {
    super(message)
    this.name = 'AuthError'
    this.code = code
  }
}

/** Sign-in backend (Firebase in the app, fake in tests). Methods throw AuthError. */
export interface AuthService {
  /** Called immediately once the session state is known, then on every change. */
  subscribe(onChange: (user: AuthUser | null) => void): Unsubscribe
  register(email: string, password: string): Promise<void>
  signIn(email: string, password: string): Promise<void>
  signInWithGoogle(): Promise<void>
  linkGoogle(): Promise<void>
  signOut(): Promise<void>
  sendPasswordReset(email: string): Promise<void>
}
