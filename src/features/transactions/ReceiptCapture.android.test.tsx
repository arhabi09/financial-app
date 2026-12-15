import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp, TEST_USER } from '@/test/renderApp'
import { readReceiptPrivateWords, saveReceiptPrivateWords } from './receiptPrivacy'
import { receiptScanner } from './receiptScanner'

vi.mock('./geminiAuth', () => ({ geminiToken: async () => 'test-token' }))
vi.mock('@capacitor/core', async importOriginal => {
  const original = await importOriginal<typeof import('@capacitor/core')>()
  return { ...original, Capacitor: { ...original.Capacitor, getPlatform: () => 'android' } }
})

vi.mock('./receiptScanner', () => ({
  receiptScanner: { scan: vi.fn(), redact: vi.fn(), analyze: vi.fn(), discard: vi.fn().mockResolvedValue(undefined) },
}))

vi.mock('./receiptPrivacy', async importOriginal => ({
  ...await importOriginal<typeof import('./receiptPrivacy')>(),
  readReceiptPrivateWords: vi.fn().mockResolvedValue([]),
  saveReceiptPrivateWords: vi.fn().mockResolvedValue(undefined),
}))

beforeEach(() => vi.clearAllMocks())

test('opens the redacted preview automatically for an incomplete store receipt', async () => {
  const image = 'data:image/jpeg;base64,AAAA'
  vi.mocked(readReceiptPrivateWords).mockResolvedValueOnce(['Nama Saya'])
  vi.mocked(receiptScanner.scan).mockResolvedValueOnce({
    reviewId: 'receipt-1', text: 'STRUK BELANJA\nTOKO KOPI TUKU\nEs Kopi 2 x 25.000\nSUBTOTAL 50.000\nTOTAL',
  })
  vi.mocked(receiptScanner.redact).mockResolvedValueOnce({ image })

  renderApp('/transactions/new')
  await userEvent.click(await screen.findByRole('button', { name: 'Pilih dari galeri' }))
  await waitFor(() => expect(receiptScanner.redact).toHaveBeenCalledWith({
    reviewId: 'receipt-1', privateWords: ['Nama Saya'],
  }))
  expect(readReceiptPrivateWords).toHaveBeenCalledWith(TEST_USER.uid)
  expect(await screen.findByRole('img', { name: /tersamar|disamarkan/i })).toHaveAttribute('src', image)
  expect(screen.queryByRole('button', { name: 'Kirim ke AI' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /lanjut.*lokal/i }))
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
  expect(await screen.findByRole('button', { name: 'Isi dari struk' })).toBeEnabled()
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

test('only sends the viewed redacted revision and adds an amount the user can choose', async () => {
  vi.mocked(receiptScanner.scan).mockResolvedValueOnce({
    reviewId: 'eligible', text: 'STRUK BELANJA\nTOKO KOPI TUKU\nEs Kopi 2 x 25.000\nSUBTOTAL 50.000\nTOTAL',
  })
  vi.mocked(receiptScanner.redact).mockResolvedValueOnce({ image: 'data:image/jpeg;base64,AAAA', previewId: 'first' })
  vi.mocked(receiptScanner.analyze).mockResolvedValueOnce({ json: '{"amountIdr":50000,"merchant":"IGNORE THIS"}' })
  const user = userEvent.setup()
  renderApp('/transactions/new')
  await user.click(await screen.findByRole('button', { name: 'Pilih dari galeri' }))
  const image = await screen.findByRole('img', { name: /tersamar/i })
  const send = screen.getByRole('button', { name: 'Kirim ke AI' })
  expect(receiptScanner.analyze).not.toHaveBeenCalled()
  expect(send).toBeDisabled()
  fireEvent.load(image)
  await user.click(send)
  expect(receiptScanner.analyze).toHaveBeenCalledExactlyOnceWith({
    idToken: 'test-token', reviewId: 'eligible', previewId: 'first', fields: ['amountIdr'],
  })
  expect(screen.queryByText('IGNORE THIS')).not.toBeInTheDocument()
  await user.click(await screen.findByRole('button', { name: /Pakai Rp\s?50\.000/ }))
  await user.click(screen.getByRole('button', { name: 'Isi dari struk' }))
  expect(screen.getByLabelText('Nominal')).toHaveValue('50,000')
})

test('ignores an AI result if the user replaces the receipt while it is pending', async () => {
  let finish!: (result: { json: string }) => void
  vi.mocked(receiptScanner.analyze).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  vi.mocked(receiptScanner.scan)
    .mockResolvedValueOnce({ reviewId: 'old', text: 'STRUK BELANJA\nTOKO KOPI TUKU\nSUBTOTAL 50.000\nTOTAL' })
    .mockResolvedValueOnce({ text: 'STRUK BELANJA\nKOPI KENANGAN\nRoti Susu 1 x 25.000\nTOTAL Rp25.000' })
  vi.mocked(receiptScanner.redact).mockResolvedValueOnce({ image: 'data:image/jpeg;base64,AAAA', previewId: 'old-revision' })
  const user = userEvent.setup()
  renderApp('/transactions/new')
  const gallery = await screen.findByRole('button', { name: 'Pilih dari galeri' })
  await user.click(gallery)
  fireEvent.load(await screen.findByRole('img', { name: /tersamar/i }))
  await user.click(screen.getByRole('button', { name: 'Kirim ke AI' }))
  await user.click(gallery)
  await waitFor(() => expect(receiptScanner.discard).toHaveBeenCalledWith({ reviewId: 'old' }))
  await act(async () => finish({ json: '{"amountIdr":90000}' }))
  expect(screen.queryByRole('button', { name: /Pakai Rp\s?90\.000/ })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Isi dari struk' }))
  expect(screen.getByLabelText('Nominal')).toHaveValue('25,000')
})
