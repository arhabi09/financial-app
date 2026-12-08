import { FirebaseError } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
} from 'firebase/auth'
import { AuthError, type AuthErrorCode, type AuthService } from './authService'

const CODE_MAP: Record<string, AuthErrorCode> = {
  'auth/invalid-credential': 'invalid-credentials',
  'auth/invalid-login-credentials': 'invalid-credentials',
  'auth/wrong-password': 'invalid-credentials',
  'auth/user-not-found': 'invalid-credentials',
  'auth/invalid-email': 'invalid-credentials',
  'auth/user-disabled': 'invalid-credentials',
  'auth/network-request-failed': 'network',
  'auth/email-already-in-use': 'email-in-use',
  'auth/weak-password': 'weak-password',
  'auth/password-does-not-meet-requirements': 'weak-password',
  'auth/operation-not-allowed': 'registration-disabled',
  'auth/admin-restricted-operation': 'registration-disabled',
  'auth/too-many-requests': 'too-many-requests',
}

export function toAuthError(error: unknown): AuthError {
  const mapped: AuthErrorCode | undefined =
    error instanceof FirebaseError ? CODE_MAP[error.code] : undefined
  return new AuthError(mapped ?? 'unknown', error instanceof Error ? error.message : String(error))
}

async function mapErrors(action: () => Promise<unknown>): Promise<void> {
  try {
    await action()
  } catch (error) {
    throw toAuthError(error)
  }
}

export function createFirebaseAuth(auth: Auth): AuthService {
  return {
    subscribe(onChange) {
      return onAuthStateChanged(auth, (u) => onChange(u ? { uid: u.uid, email: u.email ?? '' } : null))
    },
    register: (email, password) => mapErrors(() => createUserWithEmailAndPassword(auth, email, password)),
    signIn: (email, password) => mapErrors(() => signInWithEmailAndPassword(auth, email, password)),
    signOut: () => mapErrors(() => signOut(auth)),
    sendPasswordReset: (email) => mapErrors(() => sendPasswordResetEmail(auth, email)),
  }
}
