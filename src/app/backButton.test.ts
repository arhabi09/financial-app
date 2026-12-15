import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { act, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { createMemoryRouter } from 'react-router'
import { decideBack, registerBackButton } from './backButton'

vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn(), exitApp: vi.fn() } }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(() => false) } }))

test('root route exits the app', () => expect(decideBack('/', true)).toBe('exit'))
test('transactions is home but filtered history can go back', () => {
  expect(decideBack('/transactions', true)).toBe('exit')
  expect(decideBack('/transactions?type=income', true)).toBe('back')
})
test('inner route with history goes back', () => expect(decideBack('/budgets', true)).toBe('back'))
test('inner route without history exits', () => expect(decideBack('/budgets', false)).toBe('exit'))

test('hardware back dismisses an open dialog before moving through history', async () => {
  let onBack: ((event: { canGoBack: boolean }) => void) | undefined
  const native = vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true)
  const listener = vi.spyOn(App, 'addListener').mockImplementation(async (_event, callback) => {
    onBack = callback as typeof onBack
    return { remove: async () => {} }
  })
  const router = createMemoryRouter([{ path: '/' }, { path: '/budgets' }], {
    initialEntries: ['/', '/budgets'],
  })
  const view = render(createElement(AlertDialog, { defaultOpen: true },
    createElement(AlertDialogContent, null,
      createElement(AlertDialogTitle, null, 'Konfirmasi'),
      createElement(AlertDialogDescription, null, 'Konfirmasi tindakan ini.'),
      createElement(AlertDialogCancel, null, 'Batal'),
    ),
  ))

  try {
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    registerBackButton(router)
    act(() => { onBack?.({ canGoBack: true }) })
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/budgets')
    act(() => { onBack?.({ canGoBack: true }) })
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/'))
  } finally {
    view.unmount()
    native.mockRestore()
    listener.mockRestore()
    router.dispose()
  }
})
