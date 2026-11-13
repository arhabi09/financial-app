import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { initI18n } from '@/i18n'

beforeEach(async () => {
  localStorage.clear()
  document.documentElement.classList.remove('dark')
  // jsdom has no matchMedia; default to a light system theme. Tests may override.
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }) as unknown as typeof window.matchMedia
  await initI18n('id')
})
