# <img src="public/favicon.svg" width="36" alt=""> Kantong

Aplikasi pencatatan keuangan pribadi yang mobile first: pemasukan, pengeluaran, dompet, kategori, anggaran, dan dashboard bulanan/tahunan, dalam Bahasa Indonesia dan Inggris. Dibangun dengan React 19, datanya disimpan di **Firebase (Firestore)** dengan login email + password, dan dibungkus Capacitor supaya bisa di-install di Android. Data yang sama bisa dibuka dari HP maupun browser laptop, dan tetap bisa dipakai saat offline.

> **Status:** login dan sinkronisasi Firebase, dompet, transaksi, anggaran, serta dashboard Ringkasan sudah tersedia. Petunjuk build APK ada di bagian Android.
> Detail fitur ada di [PRD](docs/superpowers/specs/2026-11-13-famfina-clone-design.md).
> Status rilis dan langkah deploy ada di [Handoff Kantong](docs/HANDOFF.md). Untuk uji dikte dan scan Gemini di Android, lihat [panduan backend](backend/README.md).

## Pencatatan transaksi di Kantong 1.18

Logo **K Pocket** memadukan huruf K putih dan koin hijau limau di atas latar biru. Logo ini muncul di ikon dan layar pembuka Android, tab browser, halaman masuk dan daftar, serta navigasi aplikasi. [SVG](docs/brand/kantong.svg) dan [PNG](docs/brand/kantong.png) tersedia untuk materi pendukung.

- **Beranda Transaksi** — setelah masuk, ketuk **+** di kanan bawah halaman Transaksi. Tombol ini hanya muncul di halaman tersebut. Saat formulir terbuka, keyboard tetap tertutup sampai kamu memilih kolom isian. Pilih **Dompet** langsung dari navigasi utama. Formulir tambah dan edit dompet, kategori, dan anggaran memiliki halaman sendiri.
- **Isi draf** — gunakan tombol nominal cepat, cari kategori atau dompet, atau tambahkan pilihan baru dari panel tanpa keluar dari draf. Untuk transfer, pilih dua dompet berbeda. Periksa perkiraan saldo akhir pada tanggal transaksi, termasuk biaya admin.
- **Kelola riwayat** — geser ke kiri atau buka menu **…** untuk mengedit, menduplikasi, atau menghapus transaksi. Duplikat menjadi draf bertanggal hari ini. Pilih **Urungkan** dalam 8 detik untuk memulihkan transaksi yang dihapus beserta biaya terkait. Filter dan posisi daftar dipertahankan setelah mengedit. **Reset filter** mengembalikan daftar bulan berjalan.

- **Quick Add di Android** — di widget Kantong, pilih Keluar, Masuk, atau Scan. Kalau menekan lama ikon aplikasi, pilih Pengeluaran, Pemasukan, atau Scan. Di Quick Add, isi nominal langsung atau pilih Ketik atau Bicara. Formulir ringkas mengingat dompet dan kategori terakhir per jenis transaksi. Gunakan Detail lengkap untuk melanjutkan di editor. Total hari ini hanya muncul di widget lebar jika pengguna menonaktifkan Sembunyikan nominal di widget pada menu Lainnya.
- **Ketik transaksi** — dari Tambah transaksi, coba `makan siang 25rb pake gopay`, `transfer BCA ke DANA 200rb admin 2.500`, atau `gaji dua juta setengah pakai O C B C`. Pilih Isi formulir, periksa draf, lalu simpan.
- **Dikte di Android** — tekan **Bicara** dan tunggu **Bicara sekarang**. Periksa transkrip sebelum mengisi formulir. Pengenalan lokal memerlukan Android 12 ke atas dan dukungan bahasa Indonesia. Jika izin mikrofon ditolak, buka pengaturan aplikasi dari pesan yang muncul. Jika dikte lokal gagal, pengguna bisa mengetik atau memilih **Dikte Android**. Layanan dikte Android dapat mengirim audio ke penyedia suara melalui internet. Kantong hanya membuka layanan itu setelah pengguna memilihnya.
- **Uji Gemini di Android** — pada APK 1.18 dengan akses uji, buka **Tambah transaksi → Gemini → Mulai rekam**. Ucapkan satu contoh fiktif seperti “Beli kopi dua puluh lima ribu rupiah”. Rekaman maksimal 20 detik dan baru dikirim saat kamu memilih **Kirim ke Gemini**. Periksa nominal Rp25.000 dan dompet sebelum menyimpan. Untuk struk fiktif, periksa gambar tersamarkan sebelum mengirim. Gunakan data fiktif tanpa informasi pribadi atau sensitif. Web tetap mendukung input teks dan OCR lokal.
- **Lainnya → Impor transaksi → Mutasi bank** — pilih dompet pribadi dan satu file CSV atau XLSX hingga 2 MB. Pilih lembar, periksa kolom, format tanggal dan nominal, lalu tinjau kecocokan dan perubahan saldo. Debit mengurangi saldo dan kredit menambah saldo. Mengubah catatan lama menjadi transfer menghapus kategorinya. Tunggu sinkronisasi selesai sebelum menyimpan hingga 499 catatan per impor, termasuk biaya. Gunakan rentang lebih pendek untuk file besar.

File mutasi dibaca di perangkat. Nomor rekening panjang dalam deskripsi disamarkan. Jalur Rekap Famfina tetap tersedia.

### Impor e-Statement OCBC Indonesia

Di **Lainnya → Impor transaksi → Mutasi bank**, pilih dompet pribadi dan PDF e-Statement asli. Jika terkunci, masukkan password dokumen di aplikasi. Jangan masukkan PIN atau kata sandi akun bank. Kantong membaca PDF di perangkat tanpa menyimpan password. Pilih rekening jika laporan memuat beberapa rekening IDR. Periksa empat digit terakhir, rentang tanggal transaksi, dan saldo. Tekan **Tinjau transaksi**, periksa kategori serta kemungkinan duplikat, lalu simpan.

Pembaca memakai tanggal transaksi dan memeriksa perubahan saldo dari saldo awal sampai saldo akhir. Gunakan PDF dengan teks yang bisa diseleksi, hingga 10 MB dan 100 halaman. PDF hasil scan, mata uang selain IDR, dan pecahan Rupiah belum didukung. Jika format tidak dikenali atau saldo tidak cocok, impor berhenti. Periksa apakah file asli memuat semua halaman dan gunakan rekening IDR. PDF bank lain belum didukung. Pengujian menggunakan laporan sintetis, termasuk PDF terkunci dua halaman. Kompatibilitas dengan file asli OCBC masih perlu diuji.

## Kebutuhan

- **Node.js 24**. Versinya dikunci di [`.nvmrc`](.nvmrc).
- **npm** (bawaan Node).
- **JDK 21**. Dipakai Firebase Emulator saat development dan untuk build APK. Pasang dengan `brew install openjdk@21`, lalu:
  ```bash
  sudo ln -sfn /opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk /Library/Java/JavaVirtualMachines/openjdk-21.jdk
  java -version   # harus 21.x
  ```
- Khusus build APK Android: **Android SDK** (paling mudah lewat [Android Studio](https://developer.android.com/studio)).

## Menjalankan di lokal

```bash
nvm use          # pakai Node 24 (membaca .nvmrc)
npm install      # cukup sekali
npm run dev      # menyalakan Firebase Emulator + dev server
```

Buka **http://localhost:5173**, lalu masuk dengan akun development:

| Email | Password |
|---|---|
| `dev@example.com` | `password123` |

`npm run dev` **selalu memakai Firebase Emulator** di laptop (project `demo-financial-app`), jadi data keuangan asli tidak pernah tersentuh saat development. Akun dev dibuat otomatis. Data emulator disimpan di `.emulator-data/` saat dev server dihentikan (`Ctrl+C`), lalu dimuat lagi saat dinyalakan.

- **Emulator UI** untuk melihat/mengubah isi database dan akun: http://127.0.0.1:4000
- Untuk mengosongkan data development: hentikan `npm run dev`, hapus folder `.emulator-data/`, lalu nyalakan lagi.

Tampilannya responsif:
- **Layar ≥ 768px** (laptop/tablet): navigasi di **sidebar kiri** dan konten melebar.
- **Layar < 768px** (HP): navigasi berada di **bawah**. Di halaman Transaksi, tombol **+** mengambang di kanan bawah, di atas bilah navigasi.

Untuk melihat versi HP di laptop, buka DevTools (`Cmd+Option+I`), aktifkan **Device Toolbar** (`Cmd+Shift+M`), lalu pilih ukuran HP.

## Konfigurasi Firebase

Konfigurasi project asli ada di **`.env.local`** (tidak ikut ke git). Contohnya ada di [`.env.example`](.env.example). Nilainya diambil dari Firebase Console → Project settings → Your apps → Web app. Formatnya `KUNCI=nilai`, tanpa tanda kutip dan tanpa koma.

| File | Dipakai saat | Isi |
|---|---|---|
| `.env.development` (di-commit) | `npm run dev` | project demo + emulator |
| `.env.local` (rahasia) | `npm run build`, deploy, APK | project asli |

### Login Google

1. Buka Firebase Console untuk project `financial-app-61bf2`. Di **Authentication → Sign-in method → Google**, aktifkan provider, pilih **Project support email**, lalu simpan.
2. Pastikan domain versi web diizinkan di **Authentication → Settings → Authorized domains**. Emulator lokal menyiapkan halaman pemilih akun Google tiruan.
3. Untuk APK, daftarkan Android app `com.naufal.financialapp` di **Project settings → Your apps**. Tambahkan SHA-1 dari sertifikat yang menandatangani APK rilis. Unduh ulang `google-services.json` setelah Google aktif dan sidik jari tersimpan, lalu letakkan di `android/app/google-services.json`.
4. Build ulang APK dengan keystore yang sama. Credential Manager mengambil ID token Google, lalu Firebase JS membuka sesi aplikasi agar web dan Android menggunakan data akun yang sama.

Untuk pemilik akun email/password, buka **Lainnya → Akun → Hubungkan Google** sebelum mulai memakai tombol **Masuk dengan Google**. Ini mengaitkan metode login ke akun Firebase yang sedang digunakan.

## Perintah yang tersedia

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Firebase Emulator + dev server dengan hot reload |
| `npm run dev:web` | Dev server saja, tanpa emulator (login tidak akan berhasil; untuk kerja tampilan) |
| `npm test` | Test unit & UI (Vitest, tanpa emulator) |
| `npm run test:emulator` | Test Firestore store + aturan keamanan di emulator (butuh JDK) |
| `npm run lint` | Cek kode dengan oxlint |
| `npm run build` | Cek tipe TypeScript dan build produksi ke `dist/` (project asli) |
| `npm run preview` | Menjalankan hasil build `dist/` secara lokal |
| `npm run android:release` | Build dan verifikasi APK produksi yang ditandatangani |
| `npm run cap:sync` | Build lalu salin hasilnya ke project Android |

## Menjalankan di Android

Siapkan JDK 21, Android SDK Platform 36, Build Tools 35.0.0, dan Platform Tools. Isi `.env.local` dengan konfigurasi Firebase produksi. Build ini bisa dipasang langsung di perangkat Android 7.0 ke atas dengan Android System WebView yang mutakhir.

```bash
nvm use
npm run android:release
```

Tanpa `KANTONG_AI_ORIGIN`, build rilis menyembunyikan Gemini. Untuk mereproduksi APK uji 1.18, ikuti [petunjuk konfigurasi dan batas penggunaan](docs/HANDOFF.md#gemini-dan-batas-penggunaan). Kunci Gemini dan daftar akun hanya disimpan di Cloudflare.

APK siap dipindah ke HP dari `android/app/build/outputs/apk/release/financial-app.apk`. Buka file di HP dan izinkan aplikasi pengelola file memasang aplikasi jika Android memintanya. Untuk update, pakai keystore yang sama dan naikkan `versionCode` di `android/app/build.gradle` sebelum membangun versi berikutnya.

Build rilis membaca `release.p12` (alias `financial-app`) dan `release.password` dari `~/.config/financial-app/android`. Cadangkan kedua file tersebut di tempat yang aman. Jika keduanya sudah tersimpan di lokasi lain, set `FINANCIAL_APP_SIGNING_DIR` ke direktori itu. Gunakan `ANDROID_HOME` jika SDK berada di luar lokasi bawaan macOS.

### Tes lewat Android Studio

```bash
npm run cap:sync        # build (project asli) + salin ke android/
npx cap open android    # buka di Android Studio
```

Di Android Studio, sambungkan HP (aktifkan *USB debugging*) atau pakai emulator, lalu tekan **Run ▶**.

> ⚠️ **Penting sebelum install ke HP yang kamu pakai sehari-hari:**
> - Selalu tandatangani APK dengan **keystore yang sama**. Kalau keystore berbeda, Android memaksa uninstall dulu, dan perubahan yang belum tersinkron ke server ikut hilang. Simpan keystore rilis dan password di luar repo.
> - Jangan ubah `appId`, `server.androidScheme`, atau `server.hostname` di [`capacitor.config.ts`](capacitor.config.ts) setelah aplikasi ter-install. Sesi login dan cache offline terikat ke nilai-nilai itu.

## Data & keamanan

- Data disimpan di **Firestore** di bawah `users/{uid}` (profil, `wallets`, `categories`, `transactions`, `budgets`). Struktur lengkapnya ada di PRD §8.
- **Hanya akun yang login yang bisa membaca/menulis datanya sendiri.** Aturannya ada di [`firestore.rules`](firestore.rules) dan dites di emulator (`npm run test:emulator`) sebelum di-deploy.
- Buat akun melalui **Daftar** di layar Masuk. Setiap akun punya data sendiri.
- **Offline:** setelah login pertama (butuh internet), aplikasi tetap bisa dipakai tanpa koneksi. Perubahan otomatis tersinkron saat online lagi. Status sinkron terlihat di **Lainnya → Akun**.

## Struktur project

```
src/
├── app/           # router, layout, navigasi, tombol back Android
├── auth/          # login (AuthService Firebase/fake), proteksi rute, persiapan sesi
├── data/          # tipe data, interface DataStore, store Firestore & in-memory, test kontrak
├── features/      # satu folder per fitur (auth, summary, transactions, budgets, more, settings)
├── rules/         # test aturan keamanan Firestore
├── i18n/          # inisialisasi i18next
├── locales/       # teks UI: id.json, en.json
├── lib/           # utilitas: format Rupiah, format tanggal
└── components/ui/ # komponen shadcn/ui
scripts/           # dev-seed.mjs (akun dev di emulator)
android/           # project Android (dibuat Capacitor)
docs/superpowers/  # PRD dan rencana implementasi per tahap
```

## Tech stack

React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · shadcn/ui · React Router 8 · Firebase (Auth + Firestore) · i18next · Capacitor 8 · Vitest + Testing Library
