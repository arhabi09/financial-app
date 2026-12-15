import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/test/renderApp'

async function fillAndSubmit(email = 'owner@example.com', password = 'secret123') {
  await userEvent.type(await screen.findByLabelText('Email'), email)
  await userEvent.type(screen.getByLabelText('Password'), password)
  await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
}

test('signed-out user is redirected to /login', async () => {
  const { router } = renderApp('/budgets', { user: null })
  expect(await screen.findByRole('heading', { level: 1, name: 'Masuk' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/login')
})

test('successful sign-in goes to transactions', async () => {
  renderApp('/login', { user: null })
  await fillAndSubmit()
  expect(await screen.findByRole('heading', { level: 1, name: 'Transaksi' })).toBeInTheDocument()
})

test('wrong password shows message', async () => {
  renderApp('/login', { user: null, failWith: 'invalid-credentials' })
  await fillAndSubmit()
  expect(await screen.findByText('Email atau password salah.')).toBeInTheDocument()
})

test('offline shows network message', async () => {
  renderApp('/login', { user: null, failWith: 'network' })
  await fillAndSubmit()
  expect(
    await screen.findByText('Tidak ada koneksi internet. Login pertama butuh internet.'),
  ).toBeInTheDocument()
})

test('too many attempts message', async () => {
  renderApp('/login', { user: null, failWith: 'too-many-requests' })
  await fillAndSubmit()
  expect(
    await screen.findByText('Terlalu banyak percobaan. Coba lagi beberapa menit lagi.'),
  ).toBeInTheDocument()
})

test('forgot password requires email', async () => {
  const { auth } = renderApp('/login', { user: null })
  await userEvent.click(await screen.findByRole('button', { name: 'Lupa password?' }))
  expect(await screen.findByText('Isi email dulu.')).toBeInTheDocument()
  expect(auth.resetRequests).toEqual([])
})

test('forgot password sends reset email', async () => {
  const { auth } = renderApp('/login', { user: null })
  await userEvent.type(await screen.findByLabelText('Email'), 'owner@example.com')
  await userEvent.click(screen.getByRole('button', { name: 'Lupa password?' }))
  expect(await screen.findByText('Link reset password sudah dikirim ke email kamu.')).toBeInTheDocument()
  expect(auth.resetRequests).toEqual(['owner@example.com'])
})

test('signed-in user visiting /login goes to /transactions', async () => {
  const { router } = renderApp('/login')
  expect(await screen.findByRole('heading', { level: 1, name: 'Transaksi' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/transactions')
})
