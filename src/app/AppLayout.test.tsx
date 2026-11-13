import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from './router'

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

test('renders summary at /', () => {
  renderAt('/')
  expect(screen.getByRole('heading', { level: 1, name: 'Ringkasan' })).toBeInTheDocument()
})

test('bottom nav has 4 tabs and add button', () => {
  renderAt('/')
  const nav = screen.getByRole('navigation')
  for (const name of ['Ringkasan', 'Transaksi', 'Anggaran', 'Lainnya']) {
    expect(nav).toContainElement(screen.getByRole('link', { name }))
  }
  expect(screen.getByRole('link', { name: 'Tambah transaksi' })).toHaveAttribute(
    'href',
    '/transactions/new',
  )
})

test('clicking Anggaran navigates', async () => {
  renderAt('/')
  await userEvent.click(screen.getByRole('link', { name: 'Anggaran' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Anggaran' })).toBeInTheDocument()
})

test('unknown route redirects to /', () => {
  const router = renderAt('/xyz')
  expect(router.state.location.pathname).toBe('/')
  expect(screen.getByRole('heading', { level: 1, name: 'Ringkasan' })).toBeInTheDocument()
})

test('active tab has aria-current="page"', () => {
  renderAt('/budgets')
  expect(screen.getByRole('link', { name: 'Anggaran' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: 'Ringkasan' })).not.toHaveAttribute('aria-current')
})
