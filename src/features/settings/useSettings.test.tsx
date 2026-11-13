import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createMemoryStore } from '@/data/memory/memoryStore'
import { StoreProvider } from '@/data/StoreProvider'
import { i18n } from '@/i18n'
import { applyTheme, readLocalPrefs, useSettings } from './useSettings'

function setup() {
  const store = createMemoryStore()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <StoreProvider store={store}>{children}</StoreProvider>
  )
  return { store, ...renderHook(() => useSettings(), { wrapper }) }
}

function mockSystemDark(dark: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({ matches: dark }) as unknown as typeof window.matchMedia
}

test('setLanguage("en") persists to profile, i18n and localStorage', async () => {
  const { result, store } = setup()
  await act(() => result.current.setLanguage('en'))
  expect(i18n.language).toBe('en')
  expect(document.documentElement.lang).toBe('en')
  expect((await store.profile.get()).language).toBe('en')
  expect(readLocalPrefs().language).toBe('en')
  await waitFor(() => expect(result.current.settings.language).toBe('en'))
})

test('setTheme("dark") persists and applies', async () => {
  const { result, store } = setup()
  await act(() => result.current.setTheme('dark'))
  expect(document.documentElement).toHaveClass('dark')
  expect((await store.profile.get()).theme).toBe('dark')
  expect(readLocalPrefs().theme).toBe('dark')
})

test('system theme follows prefers-color-scheme', () => {
  mockSystemDark(true)
  applyTheme('system')
  expect(document.documentElement).toHaveClass('dark')
  mockSystemDark(false)
  applyTheme('system')
  expect(document.documentElement).not.toHaveClass('dark')
})

test('readLocalPrefs survives corrupt storage', () => {
  localStorage.setItem('financial-app:prefs', '{not json')
  expect(readLocalPrefs()).toEqual({ language: 'id', theme: 'system' })
})
