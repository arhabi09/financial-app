import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/test/renderApp'

test('continues to the dashboard after signing in with Google', async () => {
  const user = userEvent.setup()
  renderApp('/login', { user: null })
  await user.click(await screen.findByRole('button', { name: 'Masuk dengan Google' }))
  expect(await screen.findByRole('heading', { name: 'Ringkasan' })).toBeInTheDocument()
})

test('shows guidance for a Google credential that needs linking', async () => {
  const user = userEvent.setup()
  renderApp('/login', { user: null, failWith: 'google-link-required' })
  await user.click(await screen.findByRole('button', { name: 'Masuk dengan Google' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Masuk dengan password dulu')
})

test('adds Google to the existing account from More', async () => {
  const user = userEvent.setup()
  renderApp('/more')
  await user.click(await screen.findByRole('button', { name: 'Hubungkan Google' }))
  expect(await screen.findByText('Google terhubung.')).toBeInTheDocument()
  expect(screen.getByText('owner@example.com')).toBeInTheDocument()
})
