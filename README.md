# Financial App

Aplikasi pencatatan keuangan pribadi yang mobile first: pemasukan, pengeluaran, dompet, kategori, anggaran, dan dashboard bulanan/tahunan, dalam Bahasa Indonesia dan Inggris. Dibangun dengan React 19, datanya disimpan di **Firebase (Firestore)** dengan login email + password, dan dibungkus Capacitor supaya bisa di-install di Android. Data yang sama bisa dibuka dari HP maupun browser laptop, dan tetap bisa dipakai saat offline.

> **Status:** tahap 2 dari 7 (fondasi Firebase). Login, sinkron data, pengaturan bahasa/tema, dan aturan keamanan sudah jadi. Halaman fitur (dompet, transaksi, anggaran, dashboard) masih kosong.
> Detail fitur ada di [PRD](docs/superpowers/specs/2026-11-13-famfina-clone-design.md).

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
- **Layar < 768px** (HP): navigasi di **bawah** dengan tombol **+** di tengah, sama seperti di APK Android.

Untuk melihat versi HP di laptop, buka DevTools (`Cmd+Option+I`), aktifkan **Device Toolbar** (`Cmd+Shift+M`), lalu pilih ukuran HP.

## Konfigurasi Firebase

Konfigurasi project asli ada di **`.env.local`** (tidak ikut ke git). Contohnya ada di [`.env.example`](.env.example). Nilainya diambil dari Firebase Console → Project settings → Your apps → Web app. Formatnya `KUNCI=nilai`, tanpa tanda kutip dan tanpa koma.

| File | Dipakai saat | Isi |
|---|---|---|
| `.env.development` (di-commit) | `npm run dev` | project demo + emulator |
| `.env.local` (rahasia) | `npm run build`, deploy, APK | project asli |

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
| `npm run cap:sync` | Build lalu salin hasilnya ke project Android |

## Menjalankan di Android

Butuh JDK dan Android SDK (lihat [Kebutuhan](#kebutuhan)).

```bash
npm run cap:sync        # build (project asli) + salin ke android/
npx cap open android    # buka di Android Studio
```

Di Android Studio, sambungkan HP (aktifkan *USB debugging*) atau pakai emulator, lalu tekan **Run ▶**.

> ⚠️ **Penting sebelum install ke HP yang kamu pakai sehari-hari:**
> - Selalu tandatangani APK dengan **keystore yang sama**. Kalau keystore berbeda, Android memaksa uninstall dulu, dan perubahan yang belum tersinkron ke server ikut hilang. File keystore dan `android/keystore.properties` sudah masuk `.gitignore`. Simpan dan backup di tempat aman.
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
