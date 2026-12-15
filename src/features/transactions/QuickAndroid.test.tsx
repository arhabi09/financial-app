import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp, TEST_USER } from '@/test/renderApp'
import { localToday } from '@/lib/date'
import { quickNative } from './quickNative'

vi.mock('@capacitor/core', async importOriginal => {
  const original = await importOriginal<typeof import('@capacitor/core')>()
  return { ...original, Capacitor: { ...original.Capacitor, getPlatform: () => 'android' } }
})
vi.mock('./quickNative', () => ({
  quickNative: {
    addListener: vi.fn().mockResolvedValue({ remove: vi.fn() }),
    take: vi.fn().mockResolvedValue({}),
    widget: vi.fn().mockResolvedValue(undefined),
    listen: vi.fn(),
    stop: vi.fn().mockResolvedValue(undefined),
  },
}))

test('the widget hides amounts by default, counts fees but excludes transfers and clears on logout', async () => {
  const { store, auth } = renderApp('/transactions')
  await screen.findByLabelText('Cari catatan')
  expect(quickNative.widget).toHaveBeenLastCalledWith(expect.objectContaining({ total: undefined }))
  const entry = { date: localToday(), amount: 1000, walletId: 'w1', createdAt: '', updatedAt: '', note: '' }
  await act(async () => {
    localStorage.setItem('kantong:widget:' + TEST_USER.uid, 'show')
    window.dispatchEvent(new Event('widget-settings'))
    await store.transactions.commit(null, { put: [
      { ...entry, id: 'move', type: 'transfer', toWalletId: 'w2' },
      { ...entry, id: 'fee-move', type: 'expense', amount: 500, linkedTransferId: 'move', categoryId: 'default-adminFee' },
      { ...entry, id: 'adjust', type: 'expense', balanceAdjustment: true },
    ], remove: [] })
  })
  expect(quickNative.widget).toHaveBeenLastCalledWith(expect.objectContaining({ total: 'Rp 500' }))
  await act(() => auth.signOut())
  await waitFor(() => expect(quickNative.widget).toHaveBeenLastCalledWith({}))
})

test('dictation stays editable and a failed retry preserves the previous transcript', async () => {
  const user = userEvent.setup()
  const { store } = renderApp('/transactions/new')
  const save = vi.spyOn(store.transactions, 'commit')
  vi.mocked(quickNative.listen).mockResolvedValueOnce({ text: 'makan dua puluh lima ribu' }).mockRejectedValueOnce(Error('Denied'))
  await user.click(await screen.findByText('Bicara'))
  await user.click(await screen.findByText('Bicara'))
  expect(await screen.findByLabelText('Ketik transaksi')).toHaveValue('makan dua puluh lima ribu')
  await user.click(screen.getByText('Isi formulir'))
  expect(screen.getByLabelText('Nominal')).toHaveValue('25,000')
  expect(save).not.toHaveBeenCalled()
})
