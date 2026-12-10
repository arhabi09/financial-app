import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/test/renderApp'

const renderAt = (path: string) => renderApp(path).router

test('renders summary at /', async () => {
  renderAt('/')
  expect(await screen.findByRole('heading', { level: 1, name: 'Ringkasan' })).toBeInTheDocument()
})

test('bottom nav has 4 tabs and add button', async () => {
  renderAt('/')
  const nav = await screen.findByRole('navigation')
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
  await userEvent.click(await screen.findByRole('link', { name: 'Anggaran' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Anggaran' })).toBeInTheDocument()
})

test('unknown route redirects to /', async () => {
  const router = renderAt('/xyz')
  expect(await screen.findByRole('heading', { level: 1, name: 'Ringkasan' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/')
})

test('active tab has aria-current="page"', async () => {
  renderAt('/budgets')
  const nav = await screen.findByRole('navigation', { name: 'Navigasi utama' })
  expect(within(nav).getByRole('link', { name: 'Anggaran' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: 'Ringkasan' })).not.toHaveAttribute('aria-current')
})
