import { screen, waitFor, within } from '@testing-library/react'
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
    'KOPI KENANGAN\n' + [day, month, year].join('/') + '\nEs Kopi Susu 1 35.200\nTOTAL BAYAR Rp35.200,00',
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
  expect(screen.getByText('Barang').nextElementSibling).toHaveTextContent('Es Kopi Susu')
  const amount = screen.getByLabelText('Nominal')
  expect(amount).toHaveValue('')
  expect(seen).toHaveBeenLastCalledWith([])

  await user.click(screen.getByRole('button', { name: 'Isi dari struk' }))
  expect(amount).toHaveValue('35,200')
  expect(screen.getByLabelText('Catatan')).toHaveValue('Kopi Kenangan: Es Kopi Susu')
  const category = screen.getByRole('button', { name: /Kategori Makanan & Minuman/ })
  await user.click(category)
  await user.click(await screen.findByRole('button', { name: 'Belanja' }))
  await user.clear(amount)
  await user.type(amount, '36000')
  await user.click(screen.getByLabelText('Dompet asal'))
  await user.click(screen.getByRole('button', { name: 'Tunai' }))
  await user.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  await waitFor(() => expect(seen).toHaveBeenLastCalledWith([expect.objectContaining({
    type: 'expense', amount: 36000, walletId: 'cash', categoryId: 'default-shopping',
    date: today, note: 'Kopi Kenangan: Es Kopi Susu',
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

test('lets the user tap a likely total and fills the wallet and category used for this merchant before', async () => {
  vi.mocked(recognizeReceipt).mockResolvedValueOnce([
    'PT AYA INDAH ENDANI', 'WIPER BLADE SET 1 X 84.000 84.200', 'Total Incl. PPN Rp 129.806',
    'GO-MCBILE (E-WALLETY) Rp 128.006', '89-12-26 18:10 SHB1', 'Yuk, Bantu MR.DIV meningkatkan kualitas',
  ].join('\n'))
  const today = localToday()
  const store = createMemoryStore()
  for (const [id, name, type] of [['cash', 'Tunai', 'cash'], ['gopay', 'GoPay', 'ewallet']] as const) {
    await store.wallets.create({
      id, type, name, initialBalance: 500000, icon: 'wallet', color: '#334455', archived: false, createdAt: today,
    })
  }
  await store.transactions.commit(null, { put: [{
    id: 'earlier', type: 'expense', amount: 45000, walletId: 'cash', categoryId: 'default-bills', date: '2026-11-01',
    note: 'MR.DIY', createdAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-11-01T10:00:00.000Z',
  }], remove: [] })
  const user = userEvent.setup()
  renderApp('/transactions/new', { store })
  await screen.findByRole('button', { name: 'Pilih dari galeri' })
  await user.upload(screen.getByTestId('receipt-gallery'), new File(['receipt'], 'mrdiy.jpg', { type: 'image/jpeg' }))

  expect(await screen.findByText('Nominal di struk kurang jelas. Pilih yang sesuai:')).toBeVisible()
  const apply = screen.getByRole('button', { name: 'Isi dari struk' })
  const best = screen.getByRole('button', { name: /Pakai Rp\s?120\.000/ })
  expect(screen.getByRole('button', { name: /Pakai Rp\s?129\.806/ })).toBeVisible()
  expect(within(screen.getByRole('region', { name: 'Scan struk' })).getByText('GoPay')).toBeVisible()
  await user.click(best)
  expect(best).toHaveAttribute('aria-pressed', 'true')
  await user.click(apply)

  expect(screen.getByLabelText('Nominal')).toHaveValue('120,000')
  expect(screen.getByLabelText('Catatan')).toHaveValue('MR.DIY: WIPER BLADE SET')
  expect(screen.getByLabelText('Dompet asal')).toHaveValue('gopay')
  expect(screen.getByRole('button', { name: /Kategori Tagihan/ })).toBeVisible()
})

test('shows the scanned text so a misread receipt can be copied and reported', async () => {
  vi.mocked(recognizeReceipt).mockResolvedValueOnce('TOKO KOPI TUKU\nTOTAL Rp 5e.000')
  const user = userEvent.setup()
  const writeText = vi.spyOn(navigator.clipboard, 'writeText')
  renderApp('/transactions/new')
  await screen.findByRole('button', { name: 'Pilih dari galeri' })
  await user.upload(screen.getByTestId('receipt-gallery'), new File(['receipt'], 'receipt.png', { type: 'image/png' }))
  await user.click(await screen.findByText('Lihat teks hasil scan'))
  expect(screen.getByText(/TOTAL Rp 5e\.000/)).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Salin teks' }))
  expect(writeText).toHaveBeenCalledWith('TOKO KOPI TUKU\nTOTAL Rp 5e.000')
  expect(await screen.findByRole('button', { name: 'Teks disalin' })).toBeInTheDocument()
})
