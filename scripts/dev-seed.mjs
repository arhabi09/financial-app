// Creates the development login in the Firebase Auth emulator (never the real project).
// Runs inside `npm run dev`, after the emulators are up.
const EMAIL = 'dev@example.com'
const PASSWORD = 'password123'
const url =
  'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key'

const res = await fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: EMAIL, password: PASSWORD, returnSecureToken: false }),
})
const body = await res.json()
if (res.ok) {
  console.log(`[dev-seed] Created emulator user ${EMAIL} / ${PASSWORD}`)
} else if (body?.error?.message === 'EMAIL_EXISTS') {
  console.log(`[dev-seed] Emulator user ${EMAIL} / ${PASSWORD} already exists`)
} else {
  console.error('[dev-seed] Could not create emulator user:', body?.error?.message ?? res.status)
  process.exit(1)
}
