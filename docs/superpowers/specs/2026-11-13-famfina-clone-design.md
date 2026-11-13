# PRD — Aplikasi Keuangan Pribadi (terinspirasi Famfina)

Tanggal: 2026-11-13
Status: Draft, menunggu persetujuan

## 1. Latar belakang & tujuan

Aplikasi pencatatan keuangan pribadi untuk **satu pengguna (pemilik project)**, dipakai di **HP Android**. Dibangun dengan React 19, mobile first, lalu dibungkus **Capacitor** jadi APK yang di-install langsung (tanpa Play Store).

Tolok ukur sukses: pemilik bisa mencatat transaksi harian dengan cepat (< 10 detik per transaksi), tahu saldo tiap dompet, tahu apakah pengeluaran bulan ini masih sesuai anggaran, dan melihat ringkasan bulanan/tahunan.

## 2. Goals

1. Pencatatan **pemasukan & pengeluaran**.
2. Setiap transaksi terhubung ke **dompet** (sumber dana: tunai, rekening bank, e-wallet).
3. **Kategori** untuk pemasukan & pengeluaran.
4. **Anggaran** yang dibuat sendiri oleh pengguna (nama, nominal, kategori, periode bebas).
5. **Dashboard** per bulan dan per tahun.
6. **Dua bahasa**: Indonesia (default) & Inggris, bisa diganti di pengaturan.
7. **Backup**: export & import data ke file, supaya data tidak hilang kalau HP rusak atau ganti.

## 3. Non-goals (tidak dikerjakan di versi ini)

- Multi-user, login, akun.
- Sinkron cloud / backend / bisa dibuka di perangkat lain.
- Multi mata uang. **Hanya Rupiah (IDR)**.
- Rilis ke Play Store, iOS.
- Integrasi bank / baca SMS / OCR struk.
- Notifikasi push.

## 4. Anti-goals (gagal walaupun "jalan")

- Data hilang diam-diam (misalnya karena update aplikasi atau migrasi skema yang rusak).
- Saldo dompet tidak cocok dengan transaksi (pembulatan, transaksi dobel).
- Input transaksi ribet / butuh banyak tap.
- UI yang hanya enak di desktop.

## 5. Keputusan yang sudah diambil pemilik

| Keputusan | Pilihan |
|---|---|
| Framework | React 19 |
| Bungkus Android | Capacitor |
| Pengguna | Pemilik sendiri |
| Penyimpanan | Lokal di HP saja (offline), plus export/import backup |
| Struktur repo | Satu project, **bukan** monorepo |
| Bahasa | Indonesia + Inggris |
| Mata uang | Rupiah saja |

## 6. Approaches yang dipertimbangkan

**Bungkus Android**
- *Capacitor (dipilih)*: kode React web biasa dimasukkan ke WebView native. Bisa dites di browser saat development, dan bisa diubah jadi APK.
- PWA saja: lebih sederhana, tapi bukan APK sungguhan, dan data browser lebih rentan terhapus.
- React Native: performa paling native, tapi bukan React DOM. Library UI-nya juga beda dan tidak sesuai dengan permintaan React 19 web.

**Penyimpanan data**
- *Lokal di perangkat (dipilih)*: tanpa server, gratis, langsung jalan offline. Risiko kehilangan data ditutup dengan fitur export/import.
- Lokal + sinkron cloud (Supabase/Firebase): data aman lintas perangkat, tapi butuh login, server, dan logika sinkronisasi. Ditunda.

**Engine database lokal** *(keputusan Claude)*
- *Dexie (IndexedDB) (dipilih)*: jalan sama persis di browser saat development dan di WebView Capacitor. API-nya sederhana, ada hook reaktif (`useLiveQuery`), dan migrasi skemanya ber-versi.
- SQLite via `@capacitor-community/sqlite`: SQL asli, tapi setup di web butuh WASM (jeep-sqlite), dan development lebih ribet. Bisa dipertimbangkan nanti kalau data sudah sangat besar.

## 7. Stack teknis *(keputusan Claude, bisa dikoreksi)*

- **Vite + React 19 + TypeScript**
- **Tailwind CSS v4 + shadcn/ui** (komponen Radix) untuk UI mobile first
- **React Router** untuk navigasi
- **Dexie + dexie-react-hooks** untuk data
- **react-i18next** untuk multi bahasa
- **react-hook-form + zod** untuk form & validasi
- **Recharts** untuk grafik dashboard
- **date-fns** (locale `id` & `en-US`) untuk tanggal
- **Capacitor** (Android) + `@capacitor/filesystem` & `@capacitor/share` untuk export backup
- **Vitest + React Testing Library** untuk test
- Package manager: **pnpm**

## 8. Model data

Semua nominal disimpan sebagai **integer Rupiah** (tanpa desimal) supaya tidak ada error pembulatan.

```
Wallet        id, name, type (cash|bank|ewallet|other), initialBalance, icon, color, archived, createdAt
Category      id, name, nameKey? (kunci i18n untuk kategori default), type (income|expense),
              icon, color, archived, createdAt
Transaction   id, type (income|expense|transfer), amount, walletId, toWalletId? (khusus transfer),
              categoryId? (null untuk transfer), linkedTransferId? (untuk biaya admin transfer),
              date, note, createdAt, updatedAt
Budget        id, name, amount, categoryIds[] (1 atau lebih kategori pengeluaran),
              period (monthly|weekly|custom), startDay? (monthly: tanggal 1–28; weekly: hari 0–6),
              startDate?, endDate? (custom), archived, createdAt
Settings      language (id|en), theme (light|dark|system), lastBackupAt?
```

- **Saldo dompet dihitung** dari `initialBalance + pemasukan − pengeluaran ± transfer`, tidak disimpan, supaya tidak pernah tidak sinkron.
- **Transfer antar dompet** *(keputusan Claude)*: misalnya tarik tunai dari bank. Tanpa ini, saldo dompet jadi salah atau transfer tercatat sebagai pengeluaran palsu. Transfer **tidak** masuk ke total pemasukan/pengeluaran di dashboard.
- Kategori & dompet yang sudah dipakai **diarsipkan**, tidak dihapus, supaya riwayat transaksi tetap utuh.
- **Kategori datar, tanpa sub-kategori** *(keputusan Claude)*: lebih cepat saat input, dan anggaran/donat cukup per kategori.
- Kategori default (bisa diedit) disediakan saat pertama kali buka. Kategori default menyimpan `nameKey`, jadi **namanya ikut berganti saat bahasa diganti**. Kalau kategori di-rename pengguna, `nameKey` dikosongkan dan nama buatan pengguna dipakai apa adanya *(keputusan Claude)*.
- **Biaya admin transfer** *(keputusan Claude)*: form transfer punya kolom biaya opsional. Kalau diisi, tercipta transaksi pengeluaran terpisah (kategori "Biaya Admin", dari dompet asal) yang tertaut lewat `linkedTransferId`. Biaya ini masuk total pengeluaran dan ikut terhapus/teredit bersama transfernya.
- **Saldo di dashboard** *(keputusan Claude)*: "Total saldo" menunjukkan saldo **di akhir periode yang sedang dilihat** (untuk periode berjalan = saldo hari ini). Dompet yang diarsipkan tetap dihitung kalau saldonya bukan 0. Fungsi hitung saldo menerima batas tanggal sejak awal.

## 9. Fitur & layar

Navigasi bawah (bottom tab), 4 tab + tombol tambah di tengah:

```
┌─────────────────────────────┐
│ Ringkasan  Transaksi (+) Anggaran  Lainnya │
└─────────────────────────────┘
```

**9.1 Ringkasan (Dashboard)**
- Toggle **Bulan / Tahun**, dengan navigasi periode (‹ November 2026 ›).
- Kartu: total pemasukan, total pengeluaran, selisih (net), total saldo semua dompet.
- Bulanan: grafik donat pengeluaran per kategori, plus progres anggaran teratas.
- Tahunan: grafik batang pemasukan vs pengeluaran per bulan (12 bulan), plus kategori pengeluaran terbesar setahun.

**9.2 Transaksi**
- Daftar dikelompokkan per tanggal, dengan total per hari.
- Filter: periode, tipe, dompet, kategori. Cari berdasarkan catatan.
- Tap untuk edit, hapus dengan konfirmasi.

**9.3 Tambah/Edit transaksi** (tombol +)
- Tab tipe: Pengeluaran (default) / Pemasukan / Transfer.
- Input nominal besar dengan format ribuan (`Rp 25.000`), keyboard angka.
- Pilih kategori (grid ikon), dompet, tanggal (default hari ini), catatan opsional.
- Dompet & kategori terakhir yang dipakai diingat.

**9.4 Anggaran** (dibuat bebas oleh pengguna)
- Pengguna membuat anggaran sendiri: **nama** (misal "Makan & Jajan"), **nominal**, **satu atau lebih kategori** pengeluaran, dan **periode**:
  - *Bulanan*, mulai tanggal pilihan (1–28, misal 25 untuk siklus gajian) → berulang otomatis.
  - *Mingguan*, mulai hari pilihan → berulang otomatis.
  - *Sekali / rentang tanggal* (misal "Liburan Bali" 1–10 Des) → tidak berulang.
- Daftar anggaran menampilkan periode berjalan masing-masing: terpakai, sisa, sisa hari, progress bar. Tap untuk lihat transaksi yang termasuk dan riwayat periode sebelumnya.
- Warna: hijau < 80%, kuning 80–100%, merah > 100%.
- Satu kategori boleh masuk ke lebih dari satu anggaran (misal "Makan" di "Bulanan" dan di "Liburan") *(keputusan Claude)*.
- Nominal yang sama berlaku untuk setiap periode; tidak ada sisa yang terbawa ke periode berikutnya *(keputusan Claude)*.
- **Dashboard & daftar transaksi tetap pakai bulan/tahun kalender** (tanggal 1). Di Ringkasan bulanan, yang tampil adalah anggaran yang periodenya sedang berjalan.

**9.5 Lainnya**
- Kelola **Dompet** (tambah/edit/arsip, lihat saldo).
- Kelola **Kategori** (tambah/edit/arsip, ikon & warna).
- **Pengaturan**: bahasa, tema (terang/gelap/sistem).
- **Backup**: export ke file JSON (dibagikan lewat share sheet Android, misalnya ke Google Drive), import dari file JSON (lewat file picker, misalnya `@capawesome/capacitor-file-picker`) dengan konfirmasi "ganti semua data". Export CSV transaksi sebagai bonus.
- **Pengingat backup** *(keputusan Claude)*: banner di Ringkasan kalau backup terakhir sudah lebih dari 7 hari (atau belum pernah). Tidak ada backup otomatis di versi ini.

## 10. Multi bahasa

- Semua teks UI lewat `react-i18next`, file `src/locales/id.json` dan `src/locales/en.json`.
- Default: Bahasa Indonesia. Pilihan disimpan di Settings.
- Format angka **selalu Rupiah** (`Rp 1.250.000`) di kedua bahasa. Format tanggal mengikuti bahasa aktif.
- Nama kategori default mengikuti bahasa aktif (lewat `nameKey`, lihat §8). Kategori buatan atau yang di-rename pengguna tidak diterjemahkan.

## 11. Kebutuhan non-fungsional

- Mobile first; target utama layar 360–430px.
- **Responsif untuk web/desktop** (diputuskan 2026-11-13): mulai lebar **768px** navigasi bawah berubah jadi **sidebar kiri** (tombol "Tambah transaksi" di atas menu) dan konten melebar sampai ±1024px. Setiap layar fitur dirancang untuk dua ukuran ini (misal dashboard 2–3 kolom di layar lebar). Data di browser tetap terpisah dari data di HP (tidak ada sinkron).
- Offline 100%; tidak ada request jaringan.
- Area sentuh minimal 44px; safe area Android (notch / gesture bar) diperhatikan.
- Tombol back Android menutup dialog/kembali ke halaman sebelumnya.
- Migrasi skema Dexie selalu ber-versi; tidak pernah menghapus data.
- **Signing APK** *(keputusan Claude)*: dari build pertama yang di-install ke HP, selalu pakai **satu release keystore yang sama**. Keystore disimpan di luar repo (password lewat `android/keystore.properties` yang di-gitignore) dan wajib di-backup. Alasannya: APK dengan key berbeda memaksa uninstall, dan uninstall menghapus semua data. Update selalu di-install menimpa versi lama (`versionCode` naik).

## 12. Tahapan

1. **Init project**: Vite + React 19 + TS, Tailwind + shadcn, router, i18n, Dexie, Capacitor Android, Vitest. Layout dasar dengan bottom nav.
2. Dompet & kategori (CRUD + seed default).
3. Transaksi (tambah/edit/hapus/daftar/filter) + transfer.
4. Anggaran.
5. Dashboard bulanan & tahunan.
6. Backup export/import + pengaturan.
7. Build APK & tes di HP.

## 13. Diserahkan ke builder

- Pilihan ikon (disarankan `lucide-react`) dan palet warna.
- Detail tata letak tiap layar, selama mengikuti bagian 9.
- Struktur folder di dalam `src/` (disarankan per fitur: `src/features/<fitur>`).
