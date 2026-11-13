import { act, renderHook, waitFor } from '@testing-library/react'
import { db } from '@/db/db'
import { i18n } from '@/i18n'
import { applyTheme, loadSettings, useSettings } from './useSettings'

function mockSystemDark(dark: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: dark,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }) as unknown as typeof window.matchMedia
}

beforeEach(async () => {
  db.close()
  await db.delete()
  await db.open()
  document.documentElement.classList.remove('dark')
  mockSystemDark(false)
})

test('setLanguage("en") persists and switches i18n', async () => {
  const { result } = renderHook(() => useSettings())
  await act(() => result.current.setLanguage('en'))
  expect(i18n.language).toBe('en')
  expect(document.documentElement.lang).toBe('en')
  expect((await loadSettings()).language).toBe('en')
  await waitFor(() => expect(result.current.settings.language).toBe('en'))
})

test('setTheme("dark") persists and adds class dark', async () => {
  const { result } = renderHook(() => useSettings())
  await act(() => result.current.setTheme('dark'))
  expect(document.documentElement).toHaveClass('dark')
  expect((await loadSettings()).theme).toBe('dark')
})

test('setTheme("light") removes class dark', async () => {
  document.documentElement.classList.add('dark')
  const { result } = renderHook(() => useSettings())
  await act(() => result.current.setTheme('light'))
  expect(document.documentElement).not.toHaveClass('dark')
})

test('system theme follows prefers-color-scheme', () => {
  mockSystemDark(true)
  applyTheme('system')
  expect(document.documentElement).toHaveClass('dark')
  mockSystemDark(false)
  applyTheme('system')
  expect(document.documentElement).not.toHaveClass('dark')
})
