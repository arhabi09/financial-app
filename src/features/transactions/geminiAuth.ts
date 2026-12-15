import { getFirebase } from '@/data/firebase/app'

export async function geminiToken() {
  const { auth } = getFirebase()
  const user = auth.currentUser
  const token = await user?.getIdToken()
  if (!token || auth.currentUser !== user) throw Object.assign(new Error('Sign in required'), { code: 'AI_AUTH' })
  return token
}
