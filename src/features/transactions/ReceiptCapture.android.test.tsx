import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp, TEST_USER } from '@/test/renderApp'
import { readReceiptPrivateWords, saveReceiptPrivateWords } from './receiptPrivacy'
import { receiptScanner } from './receiptScanner'

vi.mock('./geminiAuth', () => ({ geminiToken: async () => 'test-token' }))
vi.mock('@capacitor/core', async importOriginal => {
  const original = await importOriginal<typeof import('@capacitor/core')>()
  return { ...original, Capacitor: { ...original.Capacitor, getPlatform: () => 'android', isPluginAvailable: (name: string) => name === 'GeminiVoice' } }
})

vi.mock('./voiceNative', () => ({ geminiVoice: { addListener: async () => ({ remove: vi.fn() }) } }))

vi.mock('./receiptScanner', () => ({
  receiptScanner: { scan: vi.fn(), redact: vi.fn(), analyze: vi.fn(), discard: vi.fn().mockResolvedValue(undefined) },
}))

vi.mock('./receiptPrivacy', async importOriginal => ({
  ...await importOriginal<typeof import('./receiptPrivacy')>(),
  readReceiptPrivateWords: vi.fn().mockResolvedValue([]),
  saveReceiptPrivateWords: vi.fn().mockResolvedValue(undefined),
}))

beforeEach(() => vi.clearAllMocks())

test('keeps a receipt local if no redacted revision is available', async () => {
  vi.mocked(readReceiptPrivateWords).mockResolvedValueOnce(['Nama Saya'])
  vi.mocked(receiptScanner.scan).mockResolvedValueOnce({
    reviewId: 'receipt-1', text: 'STRUK BELANJA\nTOKO KOPI TUKU\nEs Kopi 2 x 25.000\nSUBTOTAL 50.000\nTOTAL',
  })
  vi.mocked(receiptScanner.redact).mockResolvedValueOnce({})

  renderApp('/transactions/new')
  await userEvent.click(await screen.findByRole('button', { name: 'Pilih dari galeri' }))
  await waitFor(() => expect(receiptScanner.redact).toHaveBeenCalledWith({
    reviewId: 'receipt-1', privateWords: ['Nama Saya'],
  }))
  expect(readReceiptPrivateWords).toHaveBeenCalledWith(TEST_USER.uid)
  expect(receiptScanner.analyze).not.toHaveBeenCalled()
  await waitFor(() => expect(receiptScanner.discard).toHaveBeenCalledWith({ reviewId: 'receipt-1' }))
})

test('never prepares a preview for a payment proof', async () => {
  vi.mocked(receiptScanner.scan).mockResolvedValueOnce({
    reviewId: 'receipt-2', text: 'Bukti Pembayaran QRIS\nNama Merchant: Apotek Sehat\nNominal Rp75.000',
  })
  renderApp('/transactions/new')
  await userEvent.click(await screen.findByRole('button', { name: 'Foto struk' }))
  await waitFor(() => expect(receiptScanner.discard).toHaveBeenCalledWith({ reviewId: 'receipt-2' }))
  expect(receiptScanner.redact).not.toHaveBeenCalled()
  expect(receiptScanner.analyze).not.toHaveBeenCalled()
})

test('keeps the local draft if creating a redacted preview fails', async () => {
  vi.mocked(receiptScanner.scan).mockResolvedValueOnce({
    reviewId: 'receipt-3', text: 'STRUK BELANJA\nTOKO KOPI TUKU\nEs Kopi 2 x 25.000\nSUBTOTAL 50.000\nTOTAL',
  })
  vi.mocked(receiptScanner.redact).mockRejectedValueOnce(new Error('no usable coordinates'))
  renderApp('/transactions/new')
  await userEvent.click(await screen.findByRole('button', { name: 'Foto struk' }))
  await waitFor(() => expect(receiptScanner.discard).toHaveBeenCalledWith({ reviewId: 'receipt-3' }))
  expect((screen.getByLabelText('Catatan') as HTMLInputElement).value).toMatch(/KOPI TUKU/i)
})

test('loads and saves the words for the signed-in account from Android settings', async () => {
  vi.mocked(readReceiptPrivateWords).mockResolvedValueOnce(['Nama Saya'])
  const user = userEvent.setup()
  renderApp('/more')
  const words = await screen.findByRole('textbox', { name: 'Kata yang ingin disamarkan' })
  await waitFor(() => expect(words).toHaveValue('Nama Saya'))
  await user.type(words, '{End}{Enter}000123456')
  await user.click(screen.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(saveReceiptPrivateWords).toHaveBeenCalledWith(TEST_USER.uid, 'Nama Saya\n000123456'))
})

test('automatically sends the masked revision for a complete receipt and fills the draft', async () => {
  vi.mocked(receiptScanner.scan).mockResolvedValueOnce({
    reviewId: 'eligible', text: 'STRUK BELANJA\nTOKO KOPI TUKU\nEs Kopi 2 x 25.000\nSUBTOTAL 50.000\nTOTAL 45.000',
  })
  vi.mocked(receiptScanner.redact).mockResolvedValueOnce({ previewId: 'first' })
  vi.mocked(receiptScanner.analyze).mockResolvedValueOnce({ json: '{"amountIdr":50000,"merchant":"Kedai"}' })
  const user = userEvent.setup()
  renderApp('/transactions/new')
  await user.click(await screen.findByRole('button', { name: 'Pilih dari galeri' }))
  await waitFor(() => expect(screen.getByLabelText('Nominal')).toHaveValue('50,000'))
  expect(screen.queryByText('Kirim ke AI')).toBeNull()
  expect(screen.queryByText('Isi dari struk')).toBeNull()
  expect(receiptScanner.analyze).toHaveBeenCalledExactlyOnceWith({
    idToken: 'test-token', reviewId: 'eligible', previewId: 'first', fields: ['amountIdr', 'merchant', 'items'],
  })
  expect(screen.getByLabelText('Nominal')).toHaveValue('50,000')
})

test('ignores an AI result if the user replaces the receipt while it is pending', async () => {
  let finish!: (result: { json: string }) => void
  vi.mocked(receiptScanner.analyze).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  vi.mocked(receiptScanner.scan)
    .mockResolvedValueOnce({ reviewId: 'old', text: 'STRUK BELANJA\nTOKO KOPI TUKU\nSUBTOTAL 50.000\nTOTAL' })
    .mockResolvedValueOnce({ text: 'STRUK BELANJA\nKOPI KENANGAN\nRoti Susu 1 x 25.000\nTOTAL Rp25.000' })
  vi.mocked(receiptScanner.redact).mockResolvedValueOnce({ previewId: 'old-revision' })
  const user = userEvent.setup()
  renderApp('/transactions/new')
  const gallery = await screen.findByRole('button', { name: 'Pilih dari galeri' })
  await user.click(gallery)
  await waitFor(() => expect(receiptScanner.analyze).toHaveBeenCalledOnce())
  await user.click(gallery)
  await waitFor(() => expect(receiptScanner.discard).toHaveBeenCalledWith({ reviewId: 'old' }))
  await act(async () => finish({ json: '{"amountIdr":90000}' }))
  expect(screen.queryByRole('button', { name: /Pakai Rp\s?90\.000/ })).not.toBeInTheDocument()
  expect(screen.getByLabelText('Nominal')).toHaveValue('25,000')
})

test('failed AI falls back to OCR and a new incomplete receipt clears the old automatic total', async () => {
  vi.mocked(receiptScanner.scan)
    .mockResolvedValueOnce({ reviewId: 'first', text: 'STRUK BELANJA\nTOKO KOPI TUKU\nTOTAL Rp25.000' })
    .mockResolvedValueOnce({ reviewId: 'second', text: 'STRUK BELANJA\nKOPI KENANGAN\nTOTAL' })
  vi.mocked(receiptScanner.redact).mockResolvedValue({ previewId: 'masked' })
  vi.mocked(receiptScanner.analyze).mockRejectedValue({ code: 'AI_QUOTA' })
  renderApp('/transactions/new')
  const gallery = await screen.findByRole('button', { name: 'Pilih dari galeri' })
  await userEvent.click(gallery)
  await waitFor(() => expect(screen.getByLabelText('Nominal')).toHaveValue('25,000'))
  await userEvent.click(gallery)
  await waitFor(() => expect(screen.getByLabelText('Nominal')).toHaveValue(''))
  expect(receiptScanner.analyze).toHaveBeenCalledTimes(2)
})

test('cancel preserves the typed draft, applying a receipt clears the old text and status', async () => {
  const user = userEvent.setup()
  renderApp('/transactions/new')
  vi.mocked(receiptScanner.scan)
    .mockResolvedValueOnce({ cancelled: true })
    .mockResolvedValueOnce({ reviewId: 'new', text: 'STRUK BELANJA\nTOKO KOPI\nTOTAL 32.000' })
  vi.mocked(receiptScanner.redact).mockResolvedValueOnce({ previewId: 'new-mask' })
  vi.mocked(receiptScanner.analyze).mockResolvedValueOnce({ json: '{"amountIdr":34500,"merchant":"Kedai"}' })
  await user.type(await screen.findByLabelText('Ketik transaksi'), 'kopi 25rb{Enter}')
  const gallery = screen.getByRole('button', { name: 'Pilih dari galeri' })
  await user.click(gallery)
  expect(screen.getByLabelText('Ketik transaksi')).toHaveValue('kopi 25rb')
  await user.click(gallery)
  await waitFor(() => expect(screen.getByLabelText('Nominal')).toHaveValue('34,500'))
  expect(screen.getByLabelText('Ketik transaksi')).toHaveValue('')
  expect(screen.queryByText(/Periksa draf di bawah/)).toBeNull()
})
