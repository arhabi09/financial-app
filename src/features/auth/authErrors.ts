import { AuthError, type AuthErrorCode } from '@/auth/authService'

const ERROR_KEYS: Record<AuthErrorCode, string> = {
  'invalid-credentials': 'auth.error.invalidCredentials',
  network: 'auth.error.network',
  'too-many-requests': 'auth.error.tooManyRequests',
  'email-in-use': 'auth.error.emailInUse',
  'weak-password': 'auth.error.weakPassword',
  'registration-disabled': 'auth.error.registrationDisabled',
  'google-cancelled': 'auth.error.googleCancelled',
  'google-unavailable': 'auth.error.googleUnavailable',
  'google-popup-blocked': 'auth.error.googlePopup',
  'google-link-required': 'auth.error.googleLinkRequired',
  'google-in-use': 'auth.error.googleInUse',
  'google-no-account': 'auth.error.googleNoAccount',
  unknown: 'auth.error.unknown',
}

export const authErrorKey = (e: unknown) => ERROR_KEYS[e instanceof AuthError ? e.code : 'unknown']

export function googleWasCancelled(error: unknown): boolean {
  return error instanceof AuthError && error.code === 'google-cancelled'
}
