import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryStore } from '@/data/memory/memoryStore'
import { localToday } from '@/lib/date'
import { renderApp } from '@/test/renderApp'
import { recognizeReceipt } from './receiptOcr'

vi.mock('./receiptOcr', () => ({ recognizeReceipt: vi.fn() }))

test('reviews a gallery scan and saves the edited expense only when confirmed', async () => {
  const today = localToday()
  const [year, month, day] = today.split('-')
  const photo = new File(['receipt'], 'receipt.png', { type: 'image/png' })
  vi.mocked(recognizeReceipt).mockResolvedValueOnce(
    'KOPI KENANGAN\n' + [day, month, year].join('/') + '\nTOTAL BAYAR Rp35.200,00',
  )
  const store = createMemoryStore()
  await store.wallets.create({
    id: 'cash', type: 'cash', name: 'Tunai', initialBalance: 100000, icon: 'wallet',
    color: '#334455', archived: false, createdAt: today,
  })
  const seen = vi.fn()
  const off = store.transactions.subscribe(seen)
  const user = userEvent.setup()
  renderApp('/transactions/new', { store })

  expect(await screen.findByRole('button', { name: 'Foto struk' })).toBeVisible()
  expect(screen.getByTestId('receipt-camera')).toHaveAttribute('capture', 'environment')
  await user.upload(screen.getByTestId('receipt-gallery'), photo)
  expect(await screen.findByText('Saran kategori')).toBeVisible()
  const amount = screen.getByLabelText('Nominal')
  expect(amount).toHaveValue('')
  expect(seen).toHaveBeenLastCalledWith([])

  await user.click(screen.getByRole('button', { name: 'Isi dari struk' }))
  expect(amount).toHaveValue('35,200')
  expect(screen.getByLabelText('Catatan')).toHaveValue('KOPI KENANGAN')
  const category = screen.getByRole('button', { name: /Kategori Makanan & Minuman/ })
  await user.click(category)
  await user.click(await screen.findByRole('button', { name: 'Belanja' }))
  await user.clear(amount)
  await user.type(amount, '36000')
  await user.selectOptions(screen.getByLabelText('Dompet asal'), 'cash')
  await user.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  await waitFor(() => expect(seen).toHaveBeenLastCalledWith([expect.objectContaining({
    type: 'expense', amount: 36000, walletId: 'cash', categoryId: 'default-shopping',
    date: today, note: 'KOPI KENANGAN',
  })]))
  off()
})

test('keeps manual entry available if OCR cannot extract text', async () => {
  vi.mocked(recognizeReceipt).mockResolvedValueOnce('')
  const user = userEvent.setup()
  renderApp('/transactions/new')
  await screen.findByRole('button', { name: 'Pilih dari galeri' })
  await user.upload(screen.getByTestId('receipt-gallery'), new File(['receipt'], 'receipt.png', { type: 'image/png' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Struk belum terbaca')
  expect(screen.getByLabelText('Nominal')).toBeEnabled()
  expect(screen.queryByRole('button', { name: 'Isi dari struk' })).not.toBeInTheDocument()
})

test('accepts a manual nominal from the receipt preview when the total is unreadable', async () => {
  vi.mocked(recognizeReceipt).mockResolvedValueOnce('TOKO KOPI TUKU\nTanggal 06/03/2024')
  const user = userEvent.setup()
  renderApp('/transactions/new')
  await screen.findByRole('button', { name: 'Pilih dari galeri' })
  await user.upload(screen.getByTestId('receipt-gallery'), new File(['receipt'], 'receipt.png', { type: 'image/png' }))
  await user.type(await screen.findByLabelText('Isi nominal struk'), '50000')
  await user.click(screen.getByRole('button', { name: 'Isi dari struk' }))
  expect(screen.getByLabelText('Nominal')).toHaveValue('50,000')
})

test('asks for the type of a bank transfer before filling the form', async () => {
  vi.mocked(recognizeReceipt).mockResolvedValueOnce('Bukti Transfer\nTransfer Berhasil\nNominal Transfer Rp75.000\nBiaya Admin Rp2.500')
  const user = userEvent.setup()
  renderApp('/transactions/new')
  await screen.findByRole('button', { name: 'Pilih dari galeri' })
  await user.upload(screen.getByTestId('receipt-gallery'), new File(['transfer'], 'transfer.png', { type: 'image/png' }))
  const apply = await screen.findByRole('button', { name: 'Isi dari struk' })
  expect(apply).toBeDisabled()
  await user.selectOptions(screen.getByLabelText('Jenis transaksi dari bukti transfer'), 'transfer')
  await user.click(apply)
  expect(screen.getByLabelText('Nominal')).toHaveValue('75,000')
  expect(screen.getByLabelText(/biaya admin/i)).toHaveValue('2,500')
  expect(screen.getByLabelText('Dompet tujuan')).toHaveValue('')
})

test('shows the payment status instead of filling a pending QRIS payment', async () => {
  vi.mocked(recognizeReceipt).mockResolvedValueOnce('Bukti Pembayaran QRIS\nStatus: Pending\nNama Merchant: Apotek Sehat\nNominal Rp75.000')
  const user = userEvent.setup()
  renderApp('/transactions/new')
  await screen.findByRole('button', { name: 'Pilih dari galeri' })
  await user.upload(screen.getByTestId('receipt-gallery'), new File(['QRIS'], 'qris.png', { type: 'image/png' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Pembayaran belum berhasil')
  expect(screen.queryByRole('button', { name: 'Isi dari struk' })).not.toBeInTheDocument()
})
