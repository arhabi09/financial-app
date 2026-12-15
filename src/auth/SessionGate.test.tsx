import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryStore } from '@/data/memory/memoryStore'
import { writeLocalPrefs } from '@/features/settings/useSettings'
import { applyLocalPrefs } from '@/features/settings/useSettings'
import { renderApp } from '@/test/renderApp'

test('boot uses local prefs before login', async () => {
  writeLocalPrefs({ language: 'en', theme: 'dark' })
  await applyLocalPrefs()
  renderApp('/login', { user: null })
  expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
  expect(document.documentElement).toHaveClass('dark')
})

test('login seeds default categories', async () => {
  const { store } = renderApp('/')
  await screen.findByRole('heading', { level: 1, name: 'Transaksi' })
  let count = 0
  store.categories.subscribe((items) => (count = items.length))
  expect(count).toBe(13)
})

test('signed-in profile language is applied and mirrored locally', async () => {
  const store = createMemoryStore()
  await store.profile.update({ language: 'en' })
  renderApp('/', { store })
  expect(await screen.findByRole('heading', { level: 1, name: 'Transactions' })).toBeInTheDocument()
  expect(JSON.parse(localStorage.getItem('financial-app:prefs')!).language).toBe('en')
})

test('seed failure shows retry', async () => {
  const store = createMemoryStore()
  const realSeed = store.seedDefaults
  let calls = 0
  store.seedDefaults = async () => {
    calls++
    if (calls === 1) throw new Error('unavailable')
    return realSeed()
  }
  renderApp('/', { store })
  expect(
    await screen.findByText('Gagal menyiapkan data. Pastikan ada koneksi internet, lalu coba lagi.'),
  ).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'Transaksi' })).toBeInTheDocument()
})

test('already-seeded user opens offline without calling seed', async () => {
  const store = createMemoryStore()
  await store.seedDefaults()
  store.seedDefaults = async () => {
    throw new Error('transactions need the server')
  }
  renderApp('/', { store })
  expect(await screen.findByRole('heading', { level: 1, name: 'Transaksi' })).toBeInTheDocument()
})
