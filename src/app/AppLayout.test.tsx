import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '@/test/renderApp'

const renderAt = (path: string) => renderApp(path).router

test('renders transactions at /', async () => {
  renderAt('/')
  expect(await screen.findByRole('heading', { level: 1, name: 'Transaksi' })).toBeInTheDocument()
})

test('bottom nav has 5 tabs and a separate floating add button', async () => {
  const router = renderAt('/transactions?type=expense')
  const nav = await screen.findByRole('navigation')
  for (const name of ['Transaksi', 'Ringkasan', 'Dompet', 'Anggaran', 'Lainnya']) {
    expect(nav).toContainElement(screen.getByRole('link', { name }))
  }
  const add = screen.getByRole('link', { name: 'Tambah transaksi' })
  expect(nav).not.toContainElement(add)
  expect(add).toHaveClass('fixed')
  expect(add).toHaveAttribute('href', '/transactions/new')
  await userEvent.click(add)
  expect(router.state.location.pathname).toBe('/transactions/new')
  expect(await screen.findByLabelText('Nominal')).not.toHaveFocus()
  expect(screen.queryByRole('link', { name: 'Tambah transaksi' })).not.toBeInTheDocument()
})

test('clicking Anggaran navigates', async () => {
  renderAt('/')
  await userEvent.click(await screen.findByRole('link', { name: 'Anggaran' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Anggaran' })).toBeInTheDocument()
})

test('unknown route redirects to transactions', async () => {
  const router = renderAt('/xyz')
  expect(await screen.findByRole('heading', { level: 1, name: 'Transaksi' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/transactions')
})

test('active tab has aria-current="page"', async () => {
  renderAt('/budgets')
  const nav = await screen.findByRole('navigation', { name: 'Navigasi utama' })
  expect(within(nav).getByRole('link', { name: 'Anggaran' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: 'Ringkasan' })).not.toHaveAttribute('aria-current')
})

test('wallets is a primary tab and no longer a More item', async () => {
  const router = renderAt('/more')
  const nav = within(await screen.findByRole('navigation'))
  const wallet = nav.getByRole('link', { name: 'Dompet' })
  expect(within(screen.getByRole('main')).queryByRole('link', { name: 'Dompet' })).toBeNull()
  await userEvent.click(wallet)
  expect(router.state.location.pathname).toBe('/wallets')
  expect(wallet).toHaveAttribute('aria-current', 'page')
  expect(nav.getByRole('link', { name: 'Lainnya' })).not.toHaveAttribute('aria-current')
})

test('old wallet bookmarks still open the wallet tab', async () => {
  const router = renderAt('/more/wallets')
  await screen.findByRole('heading', { name: 'Dompet', level: 1 })
  expect(router.state.location.pathname).toBe('/wallets')
})

test.each(['/summary', '/wallets', '/budgets', '/budgets?tab=goals', '/more'])(
  'does not show the floating transaction button on %s',
  async path => {
    renderAt(path)
    await screen.findByRole('navigation', { name: 'Navigasi utama' })
    expect(screen.queryByRole('link', { name: 'Tambah transaksi' })).not.toBeInTheDocument()
  },
)
