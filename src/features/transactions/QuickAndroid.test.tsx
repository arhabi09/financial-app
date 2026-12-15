import { Capacitor } from '@capacitor/core'
import { geminiVoice } from './voiceNative'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp, TEST_USER } from '@/test/renderApp'
import { localToday } from '@/lib/date'
import { quickNative } from './quickNative'

vi.mock('./geminiAuth', () => ({ geminiToken: async () => 'test-token' }))
vi.mock('@capacitor/core', async (importOriginal) => {
  const original = await importOriginal<typeof import('@capacitor/core')>()
  return { ...original, Capacitor: { ...original.Capacitor, getPlatform: () => 'android', isPluginAvailable: vi.fn(() => false) } }
})
vi.mock('./voiceNative', async importOriginal => ({
  ...await importOriginal<typeof import('./voiceNative')>(),
  geminiVoice: {
    addListener: vi.fn().mockResolvedValue({ remove: vi.fn() }),
    record: vi.fn().mockResolvedValue(undefined),
    send: vi.fn(),
    cancel: vi.fn().mockResolvedValue(undefined),
  },
}))
vi.mock('./quickNative', () => ({
  quickNative: {
    addListener: vi.fn().mockResolvedValue({ remove: vi.fn() }),
    take: vi.fn().mockResolvedValue({}),
    widget: vi.fn().mockResolvedValue(undefined),
    listen: vi.fn(),
    systemVoice: vi.fn(),
    microphoneSettings: vi.fn().mockResolvedValue(undefined),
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
    await store.transactions.commit(null, {
      put: [
        { ...entry, id: 'move', type: 'transfer', toWalletId: 'w2' },
        {
          ...entry,
          id: 'fee-move',
          type: 'expense',
          amount: 500,
          linkedTransferId: 'move',
          categoryId: 'default-adminFee',
        },
        { ...entry, id: 'adjust', type: 'expense', balanceAdjustment: true },
      ],
      remove: [],
    })
  })
  expect(quickNative.widget).toHaveBeenLastCalledWith(expect.objectContaining({ total: 'Rp 500' }))
  await act(() => auth.signOut())
  await waitFor(() => expect(quickNative.widget).toHaveBeenLastCalledWith({}))
})

test('dictation stays editable and a failed retry preserves the previous transcript', async () => {
  const user = userEvent.setup()
  const { store } = renderApp('/transactions/new')
  const save = vi.spyOn(store.transactions, 'commit')
  vi.mocked(quickNative.listen)
    .mockResolvedValueOnce({ text: 'makan dua puluh lima ribu' })
    .mockRejectedValueOnce(Error('Denied'))
  await user.click(await screen.findByText('Bicara'))
  await user.click(await screen.findByText('Bicara'))
  expect(await screen.findByLabelText('Ketik transaksi')).toHaveValue('makan dua puluh lima ribu')
  await user.click(screen.getByText('Isi formulir'))
  expect(screen.getByLabelText('Nominal')).toHaveValue('25,000')
  expect(save).not.toHaveBeenCalled()
})

test('a missing language offers system recognition only after an explicit choice', async () => {
  const user = userEvent.setup()
  const { router, store } = renderApp('/transactions')
  await screen.findByLabelText('Cari catatan')
  await act(() => router.navigate('/transactions/new', { state: { action: 'expense' } }))
  const save = vi.spyOn(store.transactions, 'commit')
  vi.mocked(quickNative.listen).mockRejectedValueOnce({ code: 'LANGUAGE' })
  vi.mocked(quickNative.systemVoice).mockResolvedValueOnce({ text: 'Kopi 18 ribu' })
  await user.click(await screen.findByText('Bicara'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Bahasa Indonesia')
  expect(screen.getByText(/mengirim audio/)).toBeVisible()
  expect(quickNative.systemVoice).not.toHaveBeenCalled()
  await user.click(screen.getByText('Dikte Android'))
  expect(screen.getByLabelText('Ketik transaksi')).toHaveValue('Kopi 18 ribu')
  await user.click(screen.getByText('Isi formulir'))
  expect(screen.getByLabelText('Nominal')).toHaveValue('18,000')
  expect(save).not.toHaveBeenCalled()
})

test('permission denial gives access to settings without clearing manual input', async () => {
  const user = userEvent.setup()
  renderApp('/transactions/new')
  await user.type(await screen.findByLabelText('Ketik transaksi'), 'kopi 12rb')
  vi.mocked(quickNative.listen).mockRejectedValueOnce({ code: 'DENIED' })
  await user.click(screen.getByText('Bicara'))
  await user.click(await screen.findByText('Buka pengaturan aplikasi'))
  expect(quickNative.microphoneSettings).toHaveBeenCalledTimes(1)
  await user.type(screen.getByLabelText('Ketik transaksi'), '{Enter}')
  expect(screen.getByLabelText('Nominal')).toHaveValue('12,000')
})

describe('Gemini audio on supported builds', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(Capacitor.isPluginAvailable).mockImplementation(name => name === 'GeminiVoice')
  })
  afterEach(() => { vi.mocked(Capacitor.isPluginAvailable).mockReturnValue(false) })

  test('requires an explicit send for each recording and only fills the draft', async () => {
    const user = userEvent.setup()
    const { store } = renderApp('/transactions/new')
    const commit = vi.spyOn(store.transactions, 'commit')
    await user.click(await screen.findByText('Gemini'))
    expect(geminiVoice.record).not.toHaveBeenCalled()
    await user.click(screen.getByText('Mulai rekam'))
    await user.click(await screen.findByText('Rekam ulang'))
    expect(geminiVoice.send).not.toHaveBeenCalled()
    const [[first], [second]] = vi.mocked(geminiVoice.record).mock.calls
    expect(first.id).not.toBe(second.id)
    expect(geminiVoice.cancel).toHaveBeenCalledWith(first)
    vi.mocked(geminiVoice.send).mockResolvedValueOnce({ json: JSON.stringify({ text: 'kopi 25000', amountIdr: 25000 }) })
    await user.click(await screen.findByText('Kirim ke Gemini'))
    expect(geminiVoice.send).toHaveBeenCalledWith({ ...second, idToken: 'test-token' })
    expect(await screen.findByLabelText('Nominal')).toHaveValue('25,000')
    expect(screen.getByLabelText('Ketik transaksi')).toHaveValue('kopi 25000')
    expect(commit).not.toHaveBeenCalled()
  })

  test('rejects inconsistent amounts and keeps a typed draft', async () => {
    const user = userEvent.setup()
    renderApp('/transactions/new')
    await user.type(await screen.findByLabelText('Nominal'), '7000')
    await user.click(screen.getByText('Gemini'))
    await user.click(screen.getByText('Mulai rekam'))
    vi.mocked(geminiVoice.send).mockResolvedValueOnce({ json: JSON.stringify({ text: 'kopi 25000', amountIdr: 25 }) })
    await user.click(await screen.findByText('Kirim ke Gemini'))
    expect(await screen.findByRole('alert')).toHaveTextContent('belum jelas')
    await user.click(screen.getByText('Batal'))
    expect(screen.getByLabelText('Nominal')).toHaveValue('7,000')
  })

  test('cancel discards a recording without sending audio', async () => {
    const user = userEvent.setup()
    renderApp('/transactions/new')
    await user.click(await screen.findByText('Gemini'))
    await user.click(screen.getByText('Mulai rekam'))
    await screen.findByText('Kirim ke Gemini')
    await user.click(screen.getByText('Batal'))
    expect(geminiVoice.cancel).toHaveBeenCalledWith(vi.mocked(geminiVoice.record).mock.calls[0][0])
    expect(geminiVoice.send).not.toHaveBeenCalled()
  })
})
