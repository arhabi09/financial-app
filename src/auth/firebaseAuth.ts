import { FirebaseError } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth'
import { AuthError, type AuthErrorCode, type AuthService } from './authService'
import { clearNativeGoogleState, getNativeGoogleToken, usesAndroidGoogle } from './nativeGoogle'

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

const GOOGLE_CODES: Record<string, AuthErrorCode> = {
  'auth/popup-closed-by-user': 'google-cancelled',
  'auth/cancelled-popup-request': 'google-cancelled',
  'auth/popup-blocked': 'google-popup-blocked',
  'auth/operation-not-allowed': 'google-unavailable',
  'auth/unauthorized-domain': 'google-unavailable',
  'auth/account-exists-with-different-credential': 'google-link-required',
  'auth/credential-already-in-use': 'google-in-use',
  'auth/email-already-in-use': 'google-in-use',
}

export function toAuthError(error: unknown, google = false): AuthError {
  if (error instanceof AuthError) return error
  const mapped: AuthErrorCode | undefined =
    error instanceof FirebaseError ? (google ? GOOGLE_CODES[error.code] : undefined) ?? CODE_MAP[error.code] : undefined
  return new AuthError(mapped ?? 'unknown', error instanceof Error ? error.message : String(error))
}

async function mapErrors(action: () => Promise<unknown>, google = false): Promise<void> {
  try {
    await action()
  } catch (error) {
    throw toAuthError(error, google)
  }
}

function googleProvider() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  return provider
}

export function createFirebaseAuth(auth: Auth): AuthService {
  return {
    subscribe(onChange) {
      return onIdTokenChanged(auth, (u) => onChange(u ? {
        uid: u.uid, email: u.email ?? '',
        googleLinked: u.providerData.some(provider => provider.providerId === 'google.com'),
      } : null))
    },
    register: (email, password) => mapErrors(() => createUserWithEmailAndPassword(auth, email, password)),
    signIn: (email, password) => mapErrors(() => signInWithEmailAndPassword(auth, email, password)),
    signInWithGoogle: () => mapErrors(async () => {
      if (usesAndroidGoogle()) {
        await signInWithCredential(auth, GoogleAuthProvider.credential(await getNativeGoogleToken()))
      } else {
        await signInWithPopup(auth, googleProvider())
      }
    }, true),
    linkGoogle: () => mapErrors(async () => {
      const user = auth.currentUser
      if (!user) throw new AuthError('unknown')
      if (user.providerData.some(provider => provider.providerId === 'google.com')) return
      if (usesAndroidGoogle()) {
        await linkWithCredential(user, GoogleAuthProvider.credential(await getNativeGoogleToken()))
      } else {
        await linkWithPopup(user, googleProvider())
      }
    }, true),
    signOut: () => mapErrors(async () => {
      await signOut(auth)
      void clearNativeGoogleState()
    }),
    sendPasswordReset: (email) => mapErrors(() => sendPasswordResetEmail(auth, email)),
  }
}
