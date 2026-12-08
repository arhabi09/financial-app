import { AuthError, type AuthErrorCode } from '@/auth/authService'

const ERROR_KEYS: Record<AuthErrorCode, string> = {
  'invalid-credentials': 'auth.error.invalidCredentials',
  network: 'auth.error.network',
  'too-many-requests': 'auth.error.tooManyRequests',
  'email-in-use': 'auth.error.emailInUse',
  'weak-password': 'auth.error.weakPassword',
  'registration-disabled': 'auth.error.registrationDisabled',
  unknown: 'auth.error.unknown',
}

export const authErrorKey = (e: unknown) => ERROR_KEYS[e instanceof AuthError ? e.code : 'unknown']
