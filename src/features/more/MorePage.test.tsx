import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryStore } from '@/data/memory/memoryStore'
import { renderApp, TEST_USER } from '@/test/renderApp'

test('choosing English switches the UI language', async () => {
  renderApp('/more')
  await userEvent.click(await screen.findByRole('radio', { name: 'English' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'More' })).toBeInTheDocument()
  expect(screen.getByRole('radio', { name: 'English' })).toBeChecked()
})

test('choosing dark theme applies it', async () => {
  renderApp('/more')
  await userEvent.click(await screen.findByRole('radio', { name: 'Gelap' }))
  expect(document.documentElement).toHaveClass('dark')
  expect(await screen.findByRole('radio', { name: 'Gelap' })).toBeChecked()
})

test('shows signed-in email and synced status', async () => {
  renderApp('/more')
  expect(await screen.findByText(TEST_USER.email)).toBeInTheDocument()
  expect(screen.getByText('Semua data sudah tersinkron.')).toBeInTheDocument()
})

test('sign out without pending writes signs out immediately', async () => {
  renderApp('/more')
  await userEvent.click(await screen.findByRole('button', { name: 'Keluar' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Masuk' })).toBeInTheDocument()
})

test('sign out with pending writes asks confirmation', async () => {
  renderApp('/more', { store: createMemoryStore({ pending: true }) })
  expect(await screen.findByText('Ada perubahan yang belum tersinkron ke server.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Keluar' }))
  const dialog = await screen.findByRole('alertdialog')
  expect(dialog).toHaveTextContent('Perubahan yang belum tersinkron akan hilang')
  await userEvent.click(screen.getByRole('button', { name: 'Batal' }))
  expect(screen.getByRole('heading', { level: 1, name: 'Lainnya' })).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Keluar' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Tetap keluar' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Masuk' })).toBeInTheDocument()
})
