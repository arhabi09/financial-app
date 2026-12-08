import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/test/renderApp'

test('registers from login and signs the new account in', async () => {
  const user = userEvent.setup()
  renderApp('/login', { user: null })
  await user.click(await screen.findByRole('link', { name: 'Daftar' }))
  await user.type(screen.getByLabelText('Email'), 'new@example.com')
  await user.type(screen.getByLabelText('Password', { exact: true }), 'password123')
  await user.type(screen.getByLabelText('Konfirmasi password'), 'password123')
  await user.click(screen.getByRole('button', { name: 'Daftar' }))
  expect(await screen.findByRole('heading', { name: 'Ringkasan' })).toBeInTheDocument()
})

test('rejects mismatched passwords on the register page', async () => {
  const user = userEvent.setup()
  renderApp('/register', { user: null })
  await user.type(await screen.findByLabelText('Email'), 'new@example.com')
  await user.type(screen.getByLabelText('Password', { exact: true }), 'password123')
  await user.type(screen.getByLabelText('Konfirmasi password'), 'password124')
  await user.click(screen.getByRole('button', { name: 'Daftar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Konfirmasi password tidak cocok.')
})
