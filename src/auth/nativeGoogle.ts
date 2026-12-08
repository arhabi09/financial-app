import { Capacitor, registerPlugin } from '@capacitor/core'
import { AuthError } from './authService'

interface AndroidGoogleAuth {
  getIdToken(): Promise<{ idToken: string }>
  clearCredentialState(): Promise<void>
}

const nativeGoogle = registerPlugin<AndroidGoogleAuth>('AndroidGoogleAuth')

export const usesAndroidGoogle = () => Capacitor.getPlatform() === 'android'

export async function getNativeGoogleToken(): Promise<string> {
  try {
    const { idToken } = await nativeGoogle.getIdToken()
    if (!idToken) throw new AuthError('unknown')
    return idToken
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : null
    if (code === 'GOOGLE_CANCELLED') throw new AuthError('google-cancelled')
    if (code === 'GOOGLE_NOT_CONFIGURED') throw new AuthError('google-unavailable')
    if (code === 'GOOGLE_NO_ACCOUNT') throw new AuthError('google-no-account')
    throw error
  }
}

export async function clearNativeGoogleState(): Promise<void> {
  if (usesAndroidGoogle()) await nativeGoogle.clearCredentialState().catch(() => {})
}
