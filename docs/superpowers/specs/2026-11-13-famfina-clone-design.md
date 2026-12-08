# PRD — Aplikasi Keuangan Pribadi (terinspirasi Famfina)

Tanggal: 2026-11-13 · Revisi 2: pindah ke Firebase
Status: Revisi 2, menunggu persetujuan

## 1. Latar belakang & tujuan

Aplikasi pencatatan keuangan pribadi dengan **data pribadi per akun**. Dipakai terutama di **HP Android**, dan juga dari **browser laptop** dengan **data yang sama**. Dibangun dengan React 19, mobile first dan responsif, lalu dibungkus **Capacitor** jadi APK yang di-install langsung (tanpa Play Store). Data disimpan di **Firebase (Firestore)** dengan login email + password.

Tolok ukur sukses: pemilik bisa mencatat transaksi harian dengan cepat (< 10 detik per transaksi), tahu saldo tiap dompet, tahu apakah pengeluaran masih sesuai anggaran, dan melihat ringkasan bulanan/tahunan, baik dari HP maupun laptop.

## 2. Goals

1. Pencatatan **pemasukan & pengeluaran**.
2. Setiap transaksi terhubung ke **dompet** (sumber dana: tunai, rekening bank, e-wallet).
3. **Kategori** untuk pemasukan & pengeluaran.
4. **Anggaran** yang dibuat sendiri oleh pengguna (nama, nominal, kategori, periode bebas).
5. **Dashboard** per bulan dan per tahun.
6. **Dua bahasa**: Indonesia (default) & Inggris, bisa diganti di pengaturan.
7. **Data tersinkron** antara HP dan laptop lewat Firebase, dan tetap bisa dipakai saat offline.

## 3. Non-goals (tidak dikerjakan di versi ini)

- Berbagi data pribadi lintas akun. Pencatatan bersama tersedia dalam grup Dompet Keluarga.
- Login Google / media sosial (bisa ditambah nanti).
- Export/import backup manual (data sudah aman di cloud).
- Multi mata uang. **Hanya Rupiah (IDR)**.
- Rilis ke Play Store, iOS.
- Integrasi bank / baca SMS / OCR struk.
- Notifikasi push.

## 4. Anti-goals (gagal walaupun "jalan")

- **Data keuangan bisa dibaca atau diubah orang lain** (aturan keamanan Firestore salah).
- Data hilang diam-diam (misalnya transaksi offline yang tidak pernah tersinkron, atau migrasi yang rusak).
- Saldo dompet tidak cocok dengan transaksi (pembulatan, transaksi dobel).
- Input transaksi ribet / butuh banyak tap.
- UI yang hanya enak di salah satu ukuran layar.

## 5. Keputusan yang sudah diambil pemilik

| Keputusan | Pilihan |
|---|---|
| Framework | React 19 |
| Bungkus Android | Capacitor |
| Pengguna | Setiap akun mengelola data keuangannya sendiri |
| Penyimpanan | **Firebase Firestore** (revisi 2; sebelumnya lokal saja) |
| Login | **Email + password** (Firebase Auth) |
| Lapisan data | **Repository**: implementasi Firestore untuk aplikasi, in-memory untuk test |
| Tampilan | Mobile first + responsif (sidebar mulai 768px) |
| Struktur repo | Satu project, **bukan** monorepo |
| Bahasa | Indonesia + Inggris |
| Mata uang | Rupiah saja |

## 6. Approaches yang dipertimbangkan

**Bungkus Android**
- *Capacitor (dipilih)*: kode React web biasa dimasukkan ke WebView native. Bisa dites di browser, dan bisa diubah jadi APK.
- PWA saja: lebih sederhana, tapi bukan APK sungguhan.
- React Native: bukan React DOM; tidak sesuai permintaan React 19 web.

**Penyimpanan data** (revisi 2)
- *Firebase Firestore (dipilih)*: data sama di HP dan laptop, aman kalau HP hilang, dan ada cache offline bawaan. Butuh login dan aturan keamanan.
- Lokal di perangkat (Dexie): pilihan awal (tahap 1). Ditinggalkan karena data tidak bisa dibuka dari laptop.
- Lokal (Dexie) + sinkron buatan sendiri ke Firebase: kerja dua kali, karena Firestore sudah punya cache offline.

**Login**
- *Email + password (dipilih)*: jalan di browser dan WebView Capacitor tanpa plugin native.
- Google Sign-In memakai popup di web dan Android Credential Manager di APK. Firebase Auth mengelola sesi untuk kedua platform.

**Lapisan data**
- *Repository (dipilih)*: UI dan logika hanya memanggil interface (`walletRepo`, `transactionRepo`, dst.). Implementasi Firestore dipakai aplikasi, implementasi in-memory dipakai test. Test cepat, tanpa internet/Java, dan backend bisa diganti di satu tempat.
- Firestore langsung di komponen: kode lebih sedikit, tapi test butuh emulator (Java) dan kode Firestore tersebar.

## 7. Stack teknis *(keputusan Claude, bisa dikoreksi)*

- **Node 24 + npm**, **Vite + React 19 + TypeScript**
- **Tailwind CSS v4 + shadcn/ui** (Radix), ikon `lucide-react`
- **React Router**
- **Firebase JS SDK**: Auth (email/password) + Firestore dengan `persistentLocalCache` (offline)
- **firebase-tools** (CLI) untuk deploy aturan keamanan & hosting, dan menjalankan emulator
- **Firebase Hosting** untuk versi web di laptop (`https://<project>.web.app`)
- **react-i18next**, **react-hook-form + zod**, **Recharts**, **date-fns**
- **Capacitor 8** (Android)
- **Vitest + React Testing Library**; `@firebase/rules-unit-testing` untuk test aturan keamanan
- Dexie dan fake-indexeddb **dihapus**.

## 8. Model data

Semua nominal disimpan sebagai **integer Rupiah** (tanpa desimal). Tanggal transaksi `YYYY-MM-DD`; `createdAt/updatedAt` string ISO.

**Struktur Firestore** (semua data di bawah akun pemilik):

```
users/{uid}                     language, theme, seededAt
users/{uid}/wallets/{id}        name, type (cash|bank|ewallet|other), initialBalance, icon, color, archived, createdAt
users/{uid}/categories/{id}     name, nameKey?, type (income|expense), icon, color, archived, createdAt
users/{uid}/transactions/{id}   type (income|expense|transfer), amount, walletId, toWalletId?, categoryId?,
                                linkedTransferId?, date, note, createdAt, updatedAt
users/{uid}/budgets/{id}        name, amount, categoryIds[], period (monthly|weekly|custom),
                                startDay?, startDate?, endDate?, archived, createdAt
```

- **ID dokumen** dibuat di aplikasi (`crypto.randomUUID()`), supaya bisa langsung dipakai saat offline.
- **Kategori default memakai ID tetap** `default-<kunci>` (misal `default-food`). Seed berjalan sekali, dalam satu transaksi Firestore yang mengecek `users/{uid}.seededAt`. Kalau HP dan laptop login pertama kali bersamaan, kategori tidak dobel, dan kategori yang sudah di-rename tidak tertimpa.
- **Saldo dompet dihitung** dari `initialBalance + pemasukan − pengeluaran ± transfer`, tidak disimpan.
- **Saldo tidak boleh negatif** (diputuskan pemilik): `initialBalance` ≥ 0 (dijaga juga di aturan Firestore), dan form pengeluaran/transfer **menolak** nominal yang membuat saldo dompet di bawah 0 pada tanggal itu, dengan pesan sisa saldo (tahap 4). Mengedit/menghapus transaksi lama yang membuat saldo jadi negatif juga ditolak.
- **Transfer antar dompet**: tidak masuk total pemasukan/pengeluaran di dashboard.
- Kategori & dompet yang sudah dipakai **diarsipkan**, tidak dihapus.
- **Kategori datar**, tanpa sub-kategori.
- Kategori default menyimpan `nameKey`, jadi **namanya ikut bahasa aktif**. Kalau di-rename, `nameKey` dihapus.
- **Biaya admin transfer**: kolom biaya opsional di form transfer. Kalau diisi, tercipta pengeluaran terpisah (kategori "Biaya Admin", dompet asal) yang tertaut lewat `linkedTransferId`. Ditulis dalam **satu batch** bersama transfernya, dan ikut terhapus/teredit bersamanya.
- **Saldo di dashboard**: saldo **di akhir periode yang dilihat**. Dompet arsip ikut dihitung kalau saldonya bukan 0.
- **Volume data** *(keputusan Claude)*: aplikasi memuat semua transaksi pengguna lewat satu listener realtime dan menghitung saldo/ringkasan di aplikasi. Untuk pemakaian pribadi (±2.000 transaksi/tahun) ini aman di kuota gratis Firestore (50.000 baca/hari). Kalau nanti data sudah > 20.000 transaksi, tambahkan dokumen ringkasan per bulan; cukup diubah di lapisan repository.

**Lapisan repository**

- Interface per entitas di `src/data/`: `list`/`subscribe` (realtime, mengembalikan fungsi unsubscribe), `get`, `create`, `update`, `archive` (atau `remove` untuk transaksi), plus `addTransferWithFee` untuk transfer + biaya (atomik).
- Dua implementasi: `firestore/` (aplikasi) dan `memory/` (test). Keduanya lulus **satu test suite kontrak yang sama**. Test kontrak untuk Firestore dijalankan ke emulator kalau tersedia.
- Hook React (`useWallets`, dst.) hanya bicara ke repository, lewat context, sehingga test UI memakai repository in-memory.

## 9. Fitur & layar

**9.0 Masuk (login)**
- Layar masuk: email, password, tombol **Masuk**, dan link **Lupa password** (kirim email reset dari Firebase).
- Pesan error yang jelas dan diterjemahkan (password salah, tidak ada internet, terlalu banyak percobaan).
- **Daftar akun** memakai email dan password melalui Firebase Auth. Akun baru langsung masuk dan mendapatkan kategori awal. Firestore membatasi data berdasarkan UID akun.
- **Masuk dengan Google** tersedia di web dan APK. Akun yang sudah memakai password dapat menautkan Google lewat bagian Akun.
- Sesi login tersimpan; pemilik cukup login sekali per perangkat. Tombol **Keluar** ada di Lainnya.
- Semua halaman lain hanya bisa dibuka setelah login.

Navigasi setelah login: bottom tab (HP) / sidebar (≥ 768px), 4 menu + tombol tambah:

```
HP:      │ Ringkasan  Transaksi (+) Anggaran  Lainnya │
Laptop:  [+ Tambah transaksi] / Ringkasan / Transaksi / Anggaran / Lainnya   (sidebar kiri)
```

**9.1 Ringkasan (Dashboard)**
- Toggle **Bulan / Tahun**, dengan navigasi periode (‹ November 2026 ›).
- Kartu: total pemasukan, total pengeluaran, selisih (net), total saldo semua dompet.
- Bulanan: grafik donat pengeluaran per kategori, plus progres anggaran yang sedang berjalan.
- Tahunan: grafik batang pemasukan vs pengeluaran per bulan (12 bulan), plus kategori pengeluaran terbesar setahun.
- Layar lebar: kartu dan grafik dalam 2–3 kolom.

**9.2 Transaksi**
- Daftar dikelompokkan per tanggal, dengan total per hari.
- Filter: periode, tipe, dompet, kategori. Cari berdasarkan catatan.
- Tap untuk edit, hapus dengan konfirmasi.
- Transaksi yang belum tersinkron ke server diberi tanda kecil (ikon awan dicoret).

**9.3 Tambah/Edit transaksi** (tombol +)
- Tab tipe: Pengeluaran (default) / Pemasukan / Transfer.
- Input nominal besar dengan format ribuan koma (`Rp 25,000`), keyboard angka.
- Pilih kategori (grid ikon), dompet, tanggal (default hari ini), catatan opsional.
- Dompet & kategori terakhir yang dipakai diingat.

**9.4 Anggaran** (dibuat bebas oleh pengguna)
- Pengguna membuat anggaran sendiri: **nama**, **nominal**, **satu atau lebih kategori** pengeluaran, dan **periode**:
  - *Bulanan*, mulai tanggal pilihan (1–28) → berulang otomatis.
  - *Mingguan*, mulai hari pilihan → berulang otomatis.
  - *Sekali / rentang tanggal* → tidak berulang.
- Tiap anggaran menampilkan periode berjalan: terpakai, sisa, sisa hari, progress bar. Tap untuk lihat transaksi yang termasuk dan riwayat periode sebelumnya.
- Warna: hijau < 80%, kuning 80–100%, merah > 100%.
- Satu kategori boleh masuk ke lebih dari satu anggaran.
- Nominal sama setiap periode; tidak ada sisa yang terbawa.
- **Dashboard & daftar transaksi tetap pakai bulan/tahun kalender.**

**9.5 Lainnya**
- Kelola **Dompet** (tambah/edit/arsip, lihat saldo).
- Kelola **Kategori** (tambah/edit/arsip, ikon & warna).
- **Pengaturan**: bahasa, tema (terang/gelap/sistem).
- **Akun**: email yang sedang login, status sinkron (online/offline), tombol **Keluar**.

## 10. Multi bahasa

- Semua teks UI lewat `react-i18next` (`src/locales/id.json`, `src/locales/en.json`).
- Default: Bahasa Indonesia.
- **Bahasa & tema disimpan di `users/{uid}`** supaya sama di semua perangkat, dan **disalin ke `localStorage`** supaya layar masuk sudah tampil dengan bahasa/tema yang benar sebelum login *(keputusan Claude)*.
- Input Rupiah memakai koma (`Rp 1,250,000`), dan nominal tersimpan ditampilkan dengan format Rupiah Indonesia (`Rp 1.250.000`) di kedua bahasa. Format tanggal mengikuti bahasa aktif.
- Nama kategori default mengikuti bahasa aktif (lewat `nameKey`). Kategori buatan atau yang di-rename pengguna tidak diterjemahkan.

## 11. Kebutuhan non-fungsional

- Mobile first; target utama layar 360–430px.
- **Responsif**: mulai **768px** navigasi jadi **sidebar kiri** dan konten melebar sampai ±1024px. Setiap layar fitur dirancang untuk dua ukuran ini.
- **Keamanan** (wajib):
  - Aturan Firestore: hanya `request.auth.uid == uid` yang boleh baca/tulis `users/{uid}` dan semua isinya; semua path lain ditolak.
  - Validasi dasar di aturan: `amount` dan `initialBalance` integer ≥ 0; `type` hanya nilai yang diizinkan.
  - Aturan disimpan di repo (`firestore.rules`) dan **dites dengan emulator** sebelum di-deploy.
  - Konfigurasi Firebase dibaca dari `.env.local` (`VITE_FIREBASE_*`), tidak di-commit. `.env.example` di-commit sebagai contoh.
- **Offline**: setelah login pertama (butuh internet), aplikasi tetap bisa dibaca dan dipakai mencatat transaksi saat offline. Perubahan tersinkron otomatis saat online.
  - Selama ada perubahan yang belum tersinkron, Lainnya menampilkan peringatan. Uninstall atau logout pada saat itu akan menghilangkan perubahan tersebut, jadi **Keluar meminta konfirmasi** kalau masih ada perubahan tertunda.
- Area sentuh minimal 44px; safe area Android diperhatikan.
- Tombol back Android menutup dialog/kembali ke halaman sebelumnya.
- **Signing APK**: selalu pakai **satu release keystore yang sama** (disimpan di luar repo, wajib di-backup). Data utama ada di cloud, tapi keystore berbeda tetap memaksa uninstall dan menghapus perubahan yang belum tersinkron.
- Origin WebView Capacitor dikunci ke `https://localhost` (cache offline & sesi login terikat ke origin ini).
- **Versi web** (dipilih pemilik): di-deploy ke **Firebase Hosting**, dibuka dari browser di `https://<project>.web.app`. Rute SPA diarahkan ke `index.html`. Deploy lewat `npm run deploy` (build lalu `firebase deploy --only hosting`), selalu dengan konfigurasi project sungguhan, bukan emulator. Domain `web.app`/`firebaseapp.com` dan `localhost` (dipakai APK) sudah otomatis diizinkan di Firebase Auth.

## 12. Tahapan

1. ✅ **Init project** (selesai): Vite + React 19 + TS, Tailwind + shadcn, router, i18n, Capacitor Android, Vitest, layout responsif. Masih memakai Dexie; diganti di tahap 2. Tahap 1 belum punya layar input data, jadi **tidak ada data Dexie yang perlu dimigrasi**; Dexie langsung dihapus *(keputusan Claude)*.
2. **Fondasi Firebase**: setup project Firebase (dipandu), login/keluar, lapisan repository (interface + in-memory + Firestore + test kontrak), seed kategori default, pengaturan bahasa/tema pindah ke Firestore, aturan keamanan + test emulator + deploy, Firebase Hosting + `npm run deploy`, hapus Dexie.
3. Dompet & kategori (kelola, lihat saldo).
4. Transaksi (tambah/edit/hapus/daftar/filter) + transfer & biaya admin.
5. Anggaran.
6. Dashboard bulanan & tahunan.
7. Build APK & tes di HP.

**Prasyarat tahap 2 (dikerjakan pemilik, dipandu):**
- Membuat project di Firebase Console, mengaktifkan **Authentication → Email/Password**, membuat satu user, membuat **Firestore** (region `asia-southeast2` Jakarta *(keputusan Claude)*), dan mendaftarkan **Web app** untuk mendapatkan konfigurasi.
- Memasang **JDK 21** (dibutuhkan emulator Firestore untuk test aturan, dan juga untuk build APK di tahap 7).
- Login `firebase-tools` di laptop (`firebase login`, interaktif) untuk deploy aturan.

**Pembagian kerja setup** *(keputusan Claude)*: langkah di Firebase Console dikerjakan pemilik dengan panduan langkah demi langkah. Setelah pemilik login `firebase-tools`, Claude yang menjalankan `firebase init`, test aturan di emulator, dan menyiapkan deploy. Setiap **deploy ke project sungguhan dilakukan setelah pemilik konfirmasi**, dan hanya kalau test aturan lulus.

**Development vs data asli** *(keputusan Claude)*: `npm run dev` memakai **Firebase Emulator** (Auth + Firestore) dengan akun & data contoh, supaya development tidak pernah menyentuh data keuangan asli. Satu project Firebase saja (tanpa project dev terpisah).

## 13. Diserahkan ke builder

- Palet warna dan detail tata letak tiap layar, selama mengikuti bagian 9.
- Struktur folder di dalam `src/` (per fitur: `src/features/<fitur>`; data: `src/data/`).

## 14. Dompet keluarga

- Satu grup **Dompet Keluarga** bisa memiliki beberapa sumber dana, misalnya Tunai di Rumah, Cash Belanja, dan Tabungan Keluarga. Setiap sumber punya saldo dan riwayat sendiri. Ringkasan grup membedakan total dana keluarga dari dana yang siap dibelanjakan.
- Akses diberikan per grup lewat undangan. Usulan peran awal meliputi pemilik untuk mengelola akses, editor untuk mencatat, dan viewer untuk melihat. Riwayat mencatat siapa yang membuat atau mengubah transaksi.
- Saat mencatat transaksi, pilih sumber dana yang dipakai. Transfer antar sumber hanya memindahkan saldo. Tabungan yang sekadar menyisihkan sebagian dari saldo yang sama dicatat sebagai target agar dana tidak dihitung dua kali.
- Saat dana pribadi ditransfer ke keluarga, anggota hanya melihat sisi transaksi keluarga, nominal, dan siapa yang mengirim. Nama rekening, saldo, dan transaksi pribadi tetap privat. Usulan untuk sumber lama yang mulai dibagikan adalah menampilkan saldo saat mulai berbagi dan transaksi setelahnya.
- Lingkup awalnya undangan, akses grup, sumber dana, dan pencatatan bersama. Anggaran keluarga dicatat sebagai pengembangan lanjutan.

### Perilaku versi awal

- Pemilik membuat sumber dana baru dengan saldo awal. Setiap anggota bergabung menggunakan kode sekali pakai yang berlaku tujuh hari dan terikat ke email terverifikasi. Pemilik membagikan kode secara manual dan bisa mengubah atau mencabut akses. Mencabut akses juga membatalkan kode lama untuk email itu.
- Saldo berubah melalui transaksi Firestore saat online. Riwayat bersama bersifat tetap dan mencatat email pencatat. Koreksi dilakukan lewat transaksi penyesuaian.
- Dana dari luar grup dicatat sebagai pemasukan bersama. Migrasi riwayat dompet lama, transfer terhubung ke dompet pribadi, target tabungan, dan anggaran keluarga masuk lingkup lanjutan.
