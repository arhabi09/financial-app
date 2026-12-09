import { buildDefaultCategories } from '@/data/defaults'
import { readReceiptDraft } from './receiptDraft'

const categories = buildDefaultCategories()
const read = (lines: string[]) => readReceiptDraft(lines.join('\n'), categories)

// Tesseract output from a real MR.DIY photo, captured through the web OCR pipeline.
// Thermal printers slash their zeros, so OCR misreads many of them as 6, 8 or 9.
const mrDiyWebOcr = [
  'PT AYA INDAH ENDANI', '(NPWP: P 130.1-064.000)', 'Gedung IA ntral Lantai 3p',
  "Jalan lend 'L Sudirman Kav.anaa", 'Jakarta Selatar 12939 P', '(PS Ruko Ciater Rawa Mekar Ser pang)',
  'INVOICE', '+', 'WIPER BLADE SET -22/16 1536', 'ADB41ADB47 - 5/59 Pp', '9602926 1 X 84.000 84.200',
  'ABC ALK LR 05 4B AA 1.5V', '66874 - 12/72', '8886022971328 1 X 39.000 39.000', 'PERIOD OFFER -3.608',
  '*** Nett 36.000', 'Item(s) : 2 Qty(s) : 2', 'Total Incl. PPN Rp 129.806', 'GO-MCBILE (E-WALLETY) Rp 128.006',
  'PPN included in total Rp 11.892', 'ROR Coe BB .unanses SoOuauueSabasasd',
  '89-12-26 18:10 SHB1 GT6683 T1 RAGG040842', 'OPERATOR ID-XRWM-KASIR', 'PENUKARAN BARANG DIPERBOLEHKAN DALAM',
  'WAKTU 7 HARI SETELAH PEMBELIAN', 'CUSTOMER CARE : 021-308022789 ATAU', 'PESAN WHATSAPP 98119789187',
  '(SENIN JUMAT, 89,868 -.19 0a)', 'EMAIL: CS INDUNESTA@MROTY . COM', 'WEBSITE : WWW-MRDIY, COM/ID',
  'Yuk, Bantu MR.DIV meningkatkan kualitas', 'pelayanan!', 'H',
]

// The same receipt as a clean read, the way Android ML Kit returns it row by row.
const mrDiyClean = [
  'MR.D.I.Y.', 'PT. DAYA INDAH CENDANI', '(NPWP:05.573.130.1-063.000)', 'Gedung AIA Central, Lantai 30',
  'Jalan Jenderal Sudirman Kav.48A', 'Jakarta Selatan - 12930', '(FS Ruko Ciater Rawa Mekar Serpong)', '-INVOICE-',
  'WIPER BLADE SET -22/16 T536', 'AD041AD047 - 5/50', '9002926 1 X 84.000 84.000', 'ABC ALK LR 06 4B AA 1.5V',
  'GG074 - 12/72', '8886022971328 1 X 39.000 39.000', 'PERIOD OFFER -3.000', '*** Nett 36.000',
  'Item(s) : 2 Qty(s) : 2', 'Total Incl. PPN Rp 120.000', 'GO-MOBILE (E-WALLET) Rp 120.000',
  'PPN included in total Rp 11.892', '09-12-26 18:10 SH01 GT6003 T1 R000040842', 'OPERATOR ID-XRWM-KASIR',
  'CUSTOMER CARE : 021-30022789 ATAU', 'PESAN WHATSAPP 08119789107', '(SENIN - JUMAT, 09.00 -.19.00)',
  'EMAIL: CS.INDONESIA@MRDIY.COM', 'WEBSITE : WWW.MRDIY.COM/ID', 'Yuk, Bantu MR.DIY meningkatkan kualitas pelayanan!',
]

test('reads a clean MR.DIY receipt with a tax-inclusive total and e-wallet payment', () => {
  expect(read(mrDiyClean)).toEqual({
    amount: 120000, date: '2026-12-09', merchant: 'MR.DIY', categoryId: 'default-shopping', payment: 'gopay',
    items: ['WIPER BLADE SET -22/16 T536', 'ABC ALK LR 06 4B AA 1.5V'],
  })
})

test('settles misread MR.DIY zeros with the included PPN when total and payment disagree', () => {
  const draft = read(mrDiyWebOcr)
  expect(draft).toMatchObject({ amount: 120000, date: '2026-12-09', merchant: 'MR.DIY', categoryId: 'default-shopping', payment: 'gopay' })
  expect(draft.amountCandidates).toBeUndefined()
})

test.each<[string, string[], Record<string, unknown>]>([
  ['Indomaret', [
    'INDOMARET', 'PT. INDOMARCO PRISMATAMA', 'JL. RAYA SERPONG NO. 8', 'NPWP : 01.337.994.6-092.000',
    'Bon 2F3A-4 Kasir : KASIR', 'SARI ROTI TAWAR 1 17,500 17,500', 'INDOMILK UHT 1L 2 19,900 39,800',
    'HARGA JUAL : 57,300', 'TOTAL : 57,300', 'TUNAI : 100,000', 'KEMBALI : 42,700', 'PPN : ( 5,162)',
    'Tgl. 09-12-2026 07:45:12 V.2024.11.0', 'LAYANAN KONSUMEN INDOMARET', 'SMS/WA : 0815 2770 0000',
  ], { amount: 57300, date: '2026-12-09', merchant: 'Indomaret', items: ['SARI ROTI TAWAR', 'INDOMILK UHT 1L'], categoryId: 'default-shopping', payment: 'cash' }],
  ['Alfamart', [
    'ALFAMART', 'PT. SUMBER ALFARIA TRIJAYA, TBK', 'ALFA TOWER LT.12, ALAM SUTERA', 'NPWP : 01.336.238.9-054.000',
    'Bon 1J72-311-125 Kasir : KASIR', 'AQUA 600ML 2 3,500 7,000', 'CHITATO 68G 1 11,900 11,900',
    'Total Item 2 18,900', 'Tunai 20,000', 'Kembalian 1,100', 'Tgl. 09-12-2026 08:12:33 V.2024.10.1',
  ], { amount: 18900, date: '2026-12-09', merchant: 'Alfamart', items: ['AQUA 600ML', 'CHITATO 68G'], categoryId: 'default-shopping', payment: 'cash' }],
  ['Starbucks', [
    'STARBUCKS', 'Senayan City', 'Chk 4821 09/12/2026 15:02', '1 Caffe Latte Grande 58.000',
    'Subtotal 58.000', 'Total 58.000', 'Gopay 58.000', 'Change Due 0', 'PB1 included 5.273',
  ], { amount: 58000, date: '2026-12-09', merchant: 'Starbucks', items: ['Caffe Latte Grande'], categoryId: 'default-food', payment: 'gopay' }],
  ['KFC', [
    'KFC', 'FASTFOOD INDONESIA TBK', 'KFC SERPONG', '09/12/26 12:31 TRX#0045', '1 PANAS 1 SPICY 42.727',
    '1 MOCCA FLOAT 13.636', 'SUB TOTAL 56.363', 'PB1 10% 5.637', 'TOTAL 62.000', 'CASH 100.000', 'CHANGE 38.000',
  ], { amount: 62000, date: '2026-12-09', merchant: 'KFC', items: ['PANAS 1 SPICY', 'MOCCA FLOAT'], categoryId: 'default-food', payment: 'cash' }],
  ['SPBU Pertamina', [
    'PERTAMINA', 'SPBU 34.153.12', 'JL. RAYA SERPONG KM 7', 'Shift: 2 No. Trans: 812345',
    'Waktu: 09/12/2026 17:45:20', 'Pulau/Pompa: 3', 'Nama Produk: PERTALITE', 'Harga/Liter: Rp. 10.000',
    'Volume: (L) 15.00', 'Total Harga: Rp. 150.000', 'Operator: OPERATOR', 'CASH', 'Rp. 150.000',
  ], { amount: 150000, date: '2026-12-09', merchant: 'Pertamina', items: ['PERTALITE'], categoryId: 'default-transport', payment: 'cash' }],
  ['restaurant with service and PB1', [
    'SOLARIA', 'Mall Alam Sutera', 'Meja 12 Pax 2', '09-12-2026 19:20', 'Nasi Goreng Seafood 1 45.455',
    'Es Teh Manis 2 18.182', 'Subtotal 63.637', 'Service 5% 3.182', 'PB1 10% 6.682', 'Total 73.500',
    'Debit BCA 73.500',
  ], { amount: 73500, date: '2026-12-09', merchant: 'SOLARIA', items: ['Nasi Goreng Seafood', 'Es Teh Manis'], categoryId: 'default-food', payment: 'bca' }],
  ['Super Indo', [
    'SUPER INDO', 'PT LION SUPER INDO', 'Cabang Gading Serpong', '09/12/2026 10:15 KSR 05',
    'BERAS SLYP 5KG 1 79.900', 'TELUR AYAM 1KG 1 31.500', 'TOTAL BELANJA 111.400', 'DEBIT MANDIRI 111.400',
    'ANDA HEMAT 4.600',
  ], { amount: 111400, date: '2026-12-09', merchant: 'Super Indo', items: ['BERAS SLYP 5KG', 'TELUR AYAM 1KG'], categoryId: 'default-shopping', payment: 'mandiri' }],
  ['Guardian', [
    'Guardian', 'Living World Alam Sutera', '09/12/2026 16:44', 'BETADINE 15ML 1 24,500', 'PANADOL 10S 1 13,000',
    'TOTAL Rp 37,500', 'OVO Rp 37,500',
  ], { amount: 37500, date: '2026-12-09', merchant: 'Guardian', items: ['BETADINE 15ML', 'PANADOL 10S'], categoryId: 'default-health', payment: 'ovo' }],
  ['GoFood order screenshot', [
    'Pesanan selesai', 'GoFood', 'Ayam Geprek Bensu - Gading Serpong', '09 Des 2026, 12:10', 'Harga 35.000',
    'Biaya pengiriman 9.000', 'Biaya jasa aplikasi 2.000', 'Diskon -10.000', 'Total pembayaran Rp36.000',
    'Dibayar pakai GoPay',
  ], { amount: 36000, date: '2026-12-09', merchant: 'Ayam Geprek Bensu - Gading Serpong', categoryId: 'default-food', payment: 'gopay' }],
  ['Tokopedia invoice', [
    'Detail Transaksi', 'Tokopedia', 'Selesai', 'No. Invoice INV/20261209/MPL/4729',
    'Tanggal Pembelian 09 Desember 2026, 14:22 WIB', 'Total Harga (2 Barang) Rp150.000', 'Total Ongkos Kirim Rp10.000',
    'Biaya Layanan Rp1.000', 'Total Belanja Rp161.000', 'Metode Pembayaran BCA Virtual Account', 'Total Tagihan Rp161.000',
  ], { amount: 161000, date: '2026-12-09', merchant: 'Tokopedia', categoryId: 'default-shopping', payment: 'bca' }],
  ['PLN prepaid token', [
    'STRUK PEMBELIAN LISTRIK PRABAYAR', 'IDPEL : 512345678901', 'NAMA : PELANGGAN', 'TARIF/DAYA : R1/1300 VA',
    'NOMINAL : RP 100.000', 'ADMIN BANK : RP 2.500', 'TOTAL BAYAR : RP 102.500',
    'TOKEN : 1234-5678-9012-3456-7890', '09-12-2026 20:15',
  ], { amount: 102500, date: '2026-12-09', merchant: 'PLN', categoryId: 'default-bills' }],
  ['parking ticket', [
    'SECURE PARKING', 'Living World', 'Masuk 09/12/2026 13:02', 'Keluar 09/12/2026 15:40',
    'Durasi 2 Jam 38 Menit', 'Tarif Rp 5.000', 'Total Bayar Rp 5.000',
  ], { amount: 5000, date: '2026-12-09', merchant: 'Secure Parking', categoryId: 'default-transport' }],
  ['Mie Gacoan with QRIS tender', [
    'MIE GACOAN', 'Gading Serpong', 'No. 125 09/12/2026 19:48', 'Mie Hompimpa Lv 1 2 22.000',
    'Es Gobak Sodor 1 9.091', 'Total Item 3', 'Subtotal 31.091', 'PB1 3.109', 'Total 34.200', 'QRIS 34.200',
  ], { amount: 34200, date: '2026-12-09', merchant: 'Mie Gacoan', items: ['Mie Hompimpa Lv 1', 'Es Gobak Sodor'], categoryId: 'default-food', payment: 'qris' }],
  ['Kimia Farma', [
    'KIMIA FARMA', 'Apotek Kimia Farma Serpong', 'Tgl : 09/12/2026', 'PARACETAMOL 500MG 2 5.000 10.000',
    'GRAND TOTAL 10.000', 'TUNAI 10.000',
  ], { amount: 10000, date: '2026-12-09', merchant: 'Kimia Farma', items: ['PARACETAMOL 500MG'], categoryId: 'default-health', payment: 'cash' }],
  ['cinema', [
    'CINEMA XXI', 'Living World XXI', '09-12-2026 20:45', 'STUDIO 3 ROW F 2 TIKET', 'TOTAL Rp 100.000', 'DANA Rp 100.000',
  ], { amount: 100000, date: '2026-12-09', merchant: 'Cinema XXI', categoryId: 'default-entertainment', payment: 'dana' }],
])('reads a common Indonesian receipt: %s', (_name, lines, expected) => {
  expect(read(lines)).toEqual(expected)
})

test('reads a BCA m-Transfer screenshot as a transfer that still needs a type', () => {
  expect(read([
    'm-Transfer', 'BERHASIL', '09/12/2026 21:03:11', 'Ke 1234567890', 'BUDI SANTOSO', 'Rp 250.000,00',
    'Transfer Online', 'Berita: arisan',
  ])).toEqual({ amount: 250000, date: '2026-12-09', needsTransactionType: true })
})

test('repairs a misread leading zero in a day only when the date would otherwise be impossible', () => {
  expect(read(['TOKO MAJU', '89-12-26 18:10', 'TOTAL 10.000']).date).toBe('2026-12-09')
  expect(read(['TOKO MAJU', '19-12-26 18:10', 'TOTAL 10.000']).date).toBe('2026-12-19')
})

test('does not read a tax or discount line as the total', () => {
  expect(read(['TOKO MAJU', 'TOTAL PPN 1.100', 'TOTAL DISKON 2.000']).amount).toBeUndefined()
})

test('lists the conflicting totals so the user can tap the right one', () => {
  expect(read(['TOKO MAJU', 'TOTAL 50.000', 'TOTAL 75.000'])).toMatchObject({ amountCandidates: [50000, 75000] })
  expect(read(['TOKO MAJU', 'TOTAL 50.000', 'TOTAL 75.000', 'DEBIT BNI 75.000'])).toMatchObject({ amount: 75000, payment: 'bni' })
})

test('keeps the total when cash tendered is higher and no change line was read', () => {
  expect(read(['TOKO MAJU', 'TOTAL 57.300', 'TUNAI 100.000'])).toMatchObject({ amount: 57300, payment: 'cash' })
})

// Android ML Kit output for the same MR.DIY photo, read from the gallery on an emulator.
const mrDiyMlKit = [
  'MR.D.I.Y.', 'PT. DAYA INDAH CENDANI', 'Gedung AIA Central, Lantai 39 (NPWP:05.573. 130.1-063.000)',
  '3alan Jenderal Sudirman Kav.48A 3akarta Selatan 12930', '(FS Ruko Ciater Rawa Mekar Serpong)', '- INVOICE -',
  'WIPER BLADE SET -22/ 16 T536', 'ADe41ADO47 5/50', '9002926 1 X 84.00 84.808', 'ABC ALK LR e6 4B AA 1.5V',
  'GGO74- 12/72', '8886022971 3 28 1 X 39.00a 39.003', 'PERIOD OFFER -3.080', '*** Nett 36.00e',
  'Item(s): 2 Qty(s): 2', 'Total Incl. PPN Rp 128.00e', 'G0-MCBILE (E-WALLET) Rp 120.90',
  'PPN included in total Rp 11.892', '89-12- 26 18:10 SH81 GT6603 T1 Ree0040842', 'OPERATOR ID-XRWM-KASIR',
  'PENUKARAN BARANG DIPERBOLEHKAN DALAM', 'WAKTU 7 HARI SETELAH PEMBEL.JAN', 'CUSTOMER CARE: 021-30022789 ATAU',
  'PESAN WHATSAPP 08119789107', '(SENIN- 3UMAT, 09.60 -.19.00)', 'EMAIL: CS.INDONESIAQMRDIY.COM',
  'WEBSITE: WwW. MRDIY . COM/ID', 'Yuk, Bantu MR.DIY neningkatkan kualitas', 'pelayanani',
]

test('reads ML Kit text of the MR.DIY photo by checking the total against its included PPN', () => {
  expect(read(mrDiyMlKit)).toEqual({
    amount: 120000, date: '2026-12-09', merchant: 'MR.DIY', categoryId: 'default-shopping', payment: 'gopay',
    items: ['WIPER BLADE SET -22/ 16 T536', 'ABC ALK LR e6 4B AA 1.5V'],
  })
})

test('reads a zero printed as a letter but never offers a truncated figure as the amount', () => {
  expect(read(['TOKO MAJU', 'TOTAL Rp 45.00o'])).toMatchObject({ amount: 45000 })
  expect(read(['TOKO MAJU', 'GOPAY Rp 45.90'])).toEqual({ merchant: 'TOKO MAJU', payment: 'gopay' })
})

// Money lines ML Kit returned for tilted and skewed photos of the MR.DIY receipt.
test.each([
  ['tilted 4° clockwise', ['MR.D.I.Y.', 'Total Incl. PPN Rp 128.00e', 'GO MOBILE (E-WALLET) Rp 120.000', 'PPN included in total Rp 11. 892', '89-12- 26 18:10 SH81 GT6603 T1 ROe0040842']],
  ['seen in perspective', ['MR.D.L.Y.', 'Total Incl. PPN Rp 128.008', 'PPN included in total Rp 11.892', '89-12- 26 18:10 SHB1 GT6603 T1 ROB0940842']],
  ['blurred', ['MR.0.1.Y.', 'Total Incl. PPN Rp 120. eee', 'G0-MOBILE (E-WALLET) Rp 120.e0e', 'PPN included in total Rp 11.892', 'e9-12-26 18:1e SHe1 GT6803 T1 ROe040842']],
])('reads the MR.DIY total from a photo %s', (_, lines) => {
  expect(read(lines)).toMatchObject({ amount: 120000, date: '2026-12-09' })
})

test('checks a total that excludes tax against subtotal plus tax and service', () => {
  expect(read(['RESTO SEDERHANA', 'Subtotal 63.637', 'Service 5% 3.182', 'PB1 10% 6.682', 'Total 73.5e1'])).toMatchObject({ amount: 73501 })
  expect(read(['RESTO SEDERHANA', 'Subtotal 100.000', 'PB1 10% 10.000', 'Total 116.000'])).toMatchObject({ amount: 110000 })
})

test('does not read a tax number as a date from the future', () => {
  expect(read(['TOKO MAJU', 'NPWP 05.573.130', 'TOTAL 25.000']).date).toBeUndefined()
})

test.each(['GO MOBILE (E-WALLET) Rp 120.000', 'G0- MCBILE (E-WALLET) Rp 120.000', 'G0- MC8ILE (E- WALLET) Rp 120.000'])(
  'recognises GoPay when OCR splits or misreads GO-MOBILE: %s',
  line => expect(read(['MR.D.I.Y.', 'Total Incl. PPN Rp 120.000', line])).toMatchObject({ amount: 120000, payment: 'gopay' }),
)

test('lists goods printed on one line, with the quantity first, or above their barcode and price', () => {
  expect(read(['TOKO SERBA ADA', '2x Kopi Susu Gula Aren 36.000', 'ROTI COKLAT', '8991002101234 1 X 12.500 12.500',
    'DISKON MEMBER -2.000', 'TOTAL 46.500']).items).toEqual(['Kopi Susu Gula Aren', 'ROTI COKLAT'])
  expect(read(['TOKO SERBA ADA', 'Telp 021-5551234', 'Jl. Melati 12.000', 'TOTAL 12.000']).items).toBeUndefined()
})

test('keeps the goods out of the totals, tender and change below them', () => {
  expect(read(['WARUNG', 'Teh Botol 5.000', 'Total 5.000', 'Tunai 10.000', 'Kembali 5.000', 'Member Card 1.000']).items)
    .toEqual(['Teh Botol'])
})

// ML Kit rows from tilted and perspective photos of the MR.DIY receipt, where prices were cut or split off.
test.each([
  ['tilted 4° anticlockwise', ['MR.D.I.Y.', '-INVOICE-', 'WIPER BLADE SET -22/16 T536', 'ADe41AD947 5/50', '9002926 1 X 84.00 84.00e',
    'ABC ALK LR A6 4B AA 1.5V', 'GGO74- 12/72', '39.00e', '8886022971328 1 X 39.000', 'PERIOD OFFER -3.00e', 'Item(s): 2 Qty(s):2']],
  ['seen in perspective', ['MR.D.I.Y.', 'INVOICE-', 'WIPER BLADE SET -22/ 16 T536', 'ADe41AD947 5/50', '9002926 1 X 84.00', '84.088',
    'ABC ALK LR 06 4B AA 1.5V', 'GGO74- 12/72', '8886022971328 1 X 39.000 39.088', 'PERIOD OFFER -3.000', 'Item(s) : 2 Qty(s): 2']],
])('names both MR.DIY items from a photo %s', (_, lines) => {
  expect(read(lines).items).toEqual([expect.stringMatching(/^WIPER BLADE SET/), expect.stringMatching(/^ABC ALK LR/)])
})
