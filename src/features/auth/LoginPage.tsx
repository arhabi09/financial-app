import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate } from 'react-router'
import { KantongBrand } from '@/app/KantongBrand'
import { FullScreenSpinner, useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authErrorKey, googleWasCancelled } from './authErrors'

export function LoginPage() {
  const { t } = useTranslation()
  const { status, signIn, signInWithGoogle, sendPasswordReset } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; key: string } | null>(null)

  if (status === 'loading') return <FullScreenSpinner />
  if (status === 'signed-in') return <Navigate to="/" replace />

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      await signIn(email.trim(), password)
      navigate('/', { replace: true })
    } catch (e) {
      setMessage({ kind: 'error', key: authErrorKey(e) })
    } finally {
      setBusy(false)
    }
  }

  async function handleGoogle() {
    setBusy(true)
    setMessage(null)
    try {
      await signInWithGoogle()
    } catch (error) {
      if (!googleWasCancelled(error)) setMessage({ kind: 'error', key: authErrorKey(error) })
    } finally {
      setBusy(false)
    }
  }

  async function handleForgot() {
    if (!email.trim()) {
      setMessage({ kind: 'error', key: 'auth.error.emailRequired' })
      return
    }
    setBusy(true)
    try {
      await sendPasswordReset(email.trim())
      setMessage({ kind: 'info', key: 'auth.resetSent' })
    } catch (e) {
      setMessage({ kind: 'error', key: authErrorKey(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-5 py-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <Card className="w-full max-w-sm rounded-2xl border bg-card shadow-sm">
        <CardHeader>
          <KantongBrand />
          <h1 className="mt-2 text-[1.875rem] leading-tight font-bold tracking-tight">{t('auth.title')}</h1>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="email">{t('auth.email')}</Label>
              <Input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                className="h-11 rounded-xl"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t('auth.password')}</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                className="h-11 rounded-xl"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {message && (
              <p
                role={message.kind === 'error' ? 'alert' : 'status'}
                className={message.kind === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}
              >
                {t(message.key)}
              </p>
            )}
            <Button type="submit" className="min-h-12 w-full rounded-2xl" disabled={busy}>
              {t('auth.signIn')}
            </Button>
            <Button type="button" variant="link" className="w-full" onClick={handleForgot} disabled={busy}>
              {t('auth.forgot')}
            </Button>
          </form>
          <Button type="button" variant="outline" className="mt-2 h-11 w-full rounded-xl" disabled={busy} onClick={() => void handleGoogle()}>
            {t('auth.googleSignIn')}
          </Button>
          <p className="mt-2 text-center text-sm text-muted-foreground">
            {t('auth.noAccount')}{' '}
            <Link to="/register" className="inline-flex min-h-11 items-center font-medium text-primary-ink underline">{t('auth.register')}</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
