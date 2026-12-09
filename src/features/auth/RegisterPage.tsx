import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router'
import { KantongBrand } from '@/app/KantongBrand'
import { FullScreenSpinner, useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { authErrorKey } from './authErrors'

export function RegisterPage() {
  const { t } = useTranslation()
  const { status, register } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)

  if (status === 'loading') return <FullScreenSpinner />
  if (status === 'signed-in') return <Navigate to="/" replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    if (password.length < 6) return setError('auth.error.weakPassword')
    if (password !== confirmation) return setError('auth.error.passwordMismatch')
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      await register(email.trim(), password)
    } catch (cause) {
      setError(authErrorKey(cause))
      setBusy(false)
      submitting.current = false
    }
  }

  return <main className="flex min-h-dvh items-center justify-center bg-background px-5 py-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
    <Card className="w-full max-w-sm rounded-2xl border bg-card shadow-sm">
      <CardHeader>
        <KantongBrand />
        <h1 className="mt-2 text-[1.875rem] leading-tight font-bold tracking-tight">{t('auth.register')}</h1>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="register-email">{t('auth.email')}</Label>
            <Input id="register-email" type="email" inputMode="email" autoComplete="email" required className="h-11 rounded-xl"
              value={email} onChange={event => setEmail(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="register-password">{t('auth.password')}</Label>
            <Input id="register-password" type="password" autoComplete="new-password" required className="h-11 rounded-xl"
              value={password} onChange={event => setPassword(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="register-confirmation">{t('auth.confirmPassword')}</Label>
            <Input id="register-confirmation" type="password" autoComplete="new-password" required className="h-11 rounded-xl"
              value={confirmation} onChange={event => setConfirmation(event.target.value)} />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
          <Button type="submit" disabled={busy} className="min-h-12 w-full rounded-2xl">{t('auth.register')}</Button>
        </form>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          {t('auth.hasAccount')}{' '}
          <Link to="/login" className="inline-flex min-h-11 items-center font-medium text-primary-ink underline">{t('auth.signIn')}</Link>
        </p>
      </CardContent>
    </Card>
  </main>
}
