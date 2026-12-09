import { buildDefaultCategories } from '@/data/defaults'
import { readReceiptDraft } from './receiptDraft'

const categories = buildDefaultCategories()

// m-BCA omits the year, which is read relative to today.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-09T12:00:00'))
})
afterAll(() => vi.useRealTimers())

// ML Kit text of payment proofs and app receipts, read on an Android emulator. Personal details are replaced.
// The Danamon proof is a real screenshot; the others follow each app's labels and layout.
const proofs: [string, string, Record<string, unknown>][] = [
  ["Danamon QRIS", "Danamon\nHUFG Danamnon Amemberof (O) MUFG\nPembayaran QRIS\nA member of MUFG Danamon\nBerhasil\n06 Desember 2026, 11:06\nMerchant Tujuan Da\nD\nAGODA U Anenber of OMUFG\nJAKARTA SELATAN, 12920, ID\nNO. Referensianamu Danamon\nber of (O HUFG Amer\n1anAcquirer\n1111111111111111\nMerchant PAN Amember of (O) MUFG\noberof (O\nBANK NATIONAL NOBU\nCustomer PAN O9360000000000000000\n9360000000000000000O\nReff ID Janamon Amemberof 222222222222\nTerminal |D Dana A01\nMUFG Amember ot OMUFG\nDari Danamon Aoemb PENGIRIM\nNAMA PELANGGAN\n* **0000\nD Detail Nominal Danamon Amen\nNominal Rp758.760,00\nDar\nJumlah Danam\n1amo\nAmember of (O) MUFG\nRp758.760.00\nber of (O MUFG Mohon simpan tanda terima ini sebagai bukti yang sah\nDanar Danăm0\nOHUFG Anenber ot OM", {"amount": 758760, "date": "2026-12-06", "merchant": "AGODA"}],
  ["Danamon QRIS (original WebP)", "on anaOn\nHUFG Danamnon OHUFG Amember of (O) MUFG\nPembayaran QRIS\nA member of MUFG Danam0n\nBerhasil\nD Merchant Tujuan\n06 Desember 2026, 11:06\nAnenber ot (O MUFG\nAGODA U Da\nJAKARTA SELATAN, 12920, ID\nnan Danam0 Danamon\nNo. Referensi 1111111111111111\nMerchant PAN Amemberof (O) MUFG ber of (O MUFG Amer\nAcquirer BANK NATIONAL NOBU\nnborof OS\nCustomer PAN WO9360000000000000000\n9360000000000000000O\nReff ID Amember of 222222222222\nanamon\nTerminal |D\nMUFG Ameroberot (O MUG\nDari Anemb PENGIRIM\nDanaT A01\nDe Danamon\nNAMA PELANGGAN\nDetail Nominal ber\n* ** 0000\nNominal Rp758.760,00\nDar\nJumlah Danam Danamon\nber of (O) MUFG Amemberot OMUG Amem\n1amor\nRp758.760.000\nMohon simpan tanda terima ini sebagai bukti yang sah Amenber ot (On\nDana\nOnUFG", {"amount": 758760, "date": "2026-12-06", "merchant": "AGODA"}],
  ["Danamon QRIS (phone screenshot)", "anamon\nHUFG Danamon Amenberof (OHUFG\nPembayaran QRIS\nBerhasil\nA member of MUFG Danamon\n06 Desember 2026, 11:06\nAGODA UFG Anenberot (OMUFG\nMerchant Tujuan Da\nnarAcquirer Danarmb Danamon\nJAKARTA SELATAN, 12920, ID\nNo. Referensi 1111111111111111\nMerchant PAN Anenber ot OnUFG\nBANK NATIONAL NOBU\n9360000000000000000\nCustomer PAN Dar 9360000000000000000\nReff I anamon 222222222222\nTerminal ID ana A01\nAnember ot (O) MUFG\nDari o PENGIRIM\nDananIOn MoRAMMAD NAl UCa.\n* ** 0000\nD Detail Nominal\nTbar\nJumlah Danam Danamon\nNominal Rp758.760,00\nAner\nhamo O Rp/58.760,00\nDane Daiemo'\nber ot (OMUPG Mohon simpan tanda terima ini sebagai bukti yang sah\nAmenber ot (O", {"amount": 758760, "date": "2026-12-06", "merchant": "AGODA"}],
  ["blu QRIS", "blu\nPembayaran Berhasil\nRp 45.000\nBayar ke KOPI KENANGAN SENOPATI\nTanggal 08 Des 2026, 14:32 WIB\nSumber dana bluAccount\nMetode QRIS\nNo. Referensi 20261208143255123\nAcquirer BANK CENTRAL ASIA", {"amount": 45000, "date": "2026-12-08", "merchant": "KOPI KENANGAN SENOPATI", "categoryId": "default-food"}],
  ["blu transfer", "blu\nTransfer Berhasil\nRp 250.000\nPenerima SITI RAHMA\nBank tujuan BCA- 1234567890\nBiaya admin Rp 0\nTotal Rp 250.000\nWaktu 07 Des 2026 09:15\nCatatan arisan", {"amount": 250000, "date": "2026-12-07", "needsTransactionType": true}],
  ["m-BCA transfer", "m-BCA\nm-Transfer : BERHASIL\n07/12 10:22:11\nKe 1234567890\nBUDI SANTOSO\nRp. 500.000,00\nBerita: bayar kos\nRef. 0712102211\nStatus: Berhasil", {"amount": 500000, "date": "2026-12-07", "needsTransactionType": true}],
  ["myBCA QRIS", "myBCA\nPembayaran QRIS Berhasil\nNama Merchant WARUNG MAKAN BU TINI\nLokasi BANDUNG\nTanggal Transaksi 06 Des 2026 12:41:07\nNominal Rp 35.000,00\nBiaya Rp 0,00\nTotal Bayar Rp 35.000,00\nSumber Dana Tahapan BCA *. 4821\nNo. Referensi 6Q8W2K1L", {"amount": 35000, "date": "2026-12-06", "merchant": "WARUNG MAKAN BU TINI", "categoryId": "default-food"}],
  ["ShopeePay", "ShopeePay\nPembayaran Berhasil\nRp25.000\nDibayar ke Mie Gacoan Kemang\nMetode Pembayaran ShopeePay\nWaktu Transaksi 07-12-2026 12:04\nNo. Transaksi 234890172634512\nJenis Transaksi QRIS", {"amount": 25000, "date": "2026-12-07", "merchant": "Mie Gacoan Kemang", "categoryId": "default-food", "payment": "shopeepay"}],
  ["TikTok Shop order", "Rincian pesanan\nPesanan selesai\nToko Gadget Murah Official\nSubtotal produk Rp89.000\nSubtotal pengiriman Rp12.000\nDiskon pengiriman -Rp12.000\nBiaya layanan Rp1.000\nTotal pesanan Rp90.000\nMetode pembayaran GoPayLater\nID pesanan 578123456789012345\nWaktu pesanan 05/12/2026 21:40", {"amount": 90000, "date": "2026-12-05", "merchant": "Gadget Murah Official"}],
  ["GoFood", "gojek\nGoFood\nPesanan selesai\nSate Khas Senayan - Menteng\nHarga Rp58.000\nOngkos kirim\nRp9.000\nBiaya jasa & lainnya Rp4.500\nDiskon -Rp10.000\nTotal pembayaran Rp61.500\nDibayar pakai GoPay\n06 Des 2026, 19:20\nOrder ID F-1234567890", {"amount": 61500, "date": "2026-12-06", "merchant": "Sate Khas Senayan - Menteng", "categoryId": "default-food", "payment": "gopay"}],
  ["GoRide", "gojek\nGoRide\nPerjalanan selesai\n04 Des 2026, 08:05\nPenjemputan Stasiun Sudirman\nTujuan Gedung AIA Central\nBiaya perjalanan Rp18.000\nRp2.000\nBiaya jasa\nTotal Rp20.000\nBayar pakai GoPay", {"amount": 20000, "date": "2026-12-04", "merchant": "GoRide", "categoryId": "default-transport", "payment": "gopay"}],
  ["GrabFood", "Grab\nGrabFood\nPesanan telah diantar\nAyam Geprek Bensu - Tebet\n05 Des 2026 13:12\nSubtotal Rp 55.000\nOngkos kirim Rp 8.000\nBiaya pemesanan Rp 3.000\nPromo -Rp 15.000\nTotal Rp 51.000\nDibayar dengan\nOVO\nBooking ID A-6ZT9XKQGWBX2", {"amount": 51000, "date": "2026-12-05", "merchant": "Ayam Geprek Bensu - Tebet", "categoryId": "default-food", "payment": "ovo"}],
  ["GrabCar", "Grab\nGrabCar\nTerima kasih telah naik GrabCar\n03 Des 2026, 22:47\nDari Plaza Senayan\nKe JI. Kemang Raya No. 8\nTarif Rp 62.000\nBiaya platform Rp 2.000\nTotal yang dibayar Rp 64.000\nMetode pembayaran Tunai", {"amount": 64000, "date": "2026-12-03", "merchant": "GrabCar", "categoryId": "default-transport", "payment": "cash"}],
]

test.each(proofs)('reads the %s', (_, text, expected) => {
  const draft = readReceiptDraft(text, categories)
  expect(draft).toMatchObject(expected)
  // Proofs list no goods, so a label or fee must never turn up as one.
  expect(draft.items).toBeUndefined()
})

test('does not take a Danamon watermark for the DANA wallet', () => {
  expect(readReceiptDraft(proofs[1][1], categories).payment).toBeUndefined()
})

test('reads a yearless m-BCA date as the latest such day that has passed', () => {
  expect(readReceiptDraft('m-Transfer : BERHASIL\n07/12 10:22:11\nRp. 500.000,00', categories).date).toBe('2026-12-07')
  expect(readReceiptDraft('m-Transfer : BERHASIL\n28/12 10:22:11\nRp. 500.000,00', categories).date).toBe('2025-12-28')
})

const danamonTop = [
  'Danamon', 'Pembayaran QRIS', 'Berhasil', '06 Desember 2026, 11:06', 'Merchant Tujuan', 'AGODA',
  'JAKARTA SELATAN, 12920, ID', 'Terminal ID A01', 'Detail Nominal',
]

// How OCR may read "Rp758.760,00" with its small raised ",00".
test.each([
  ['Nominal Rp758.760.00', 'Jumlah Rp758.760.00'],
  ['Nominal', 'Jumlah', 'Rp758.760.00'],
  ['Nominal Rp758.760,00', 'Jumlah Rp758.760 00'],
  ['Nominal Rp758.760,00', 'Jumlah Rp758.76000'],
  ['Nominal Rp758.760000', 'Jumlah Rp758.760000'],
  ['Nominal', 'Jumlah', 'Rp758.76000'],
  ['Rp758.760,00', 'Nominal', 'Rp758.760.00', 'Jumlah'],
])('reads the Danamon amount when cents are misread: %s', (...amountLines) => {
  expect(readReceiptDraft([...danamonTop, ...amountLines].join('\n'), categories)).toMatchObject({ amount: 758760, merchant: 'AGODA' })
})

test('reads cents after thousands with either separator', () => {
  const read = (line: string) => readReceiptDraft(`TOKO MAJU\nTOTAL ${line}`, categories).amount
  expect(read('Rp 1.250.000.00')).toBe(1250000)
  expect(read('Rp 1,250,000,00')).toBe(1250000)
  expect(read('Rp 45.00')).toBe(45)
  expect(read('Rp 1.250.00000')).toBe(1250000)
  expect(read('Rp 25000')).toBe(25000)
  expect(read('Rp 100000')).toBe(100000)
})
