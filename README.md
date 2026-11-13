# Financial App

Aplikasi pencatatan keuangan pribadi yang mobile first: pemasukan, pengeluaran, dompet, kategori, anggaran, dan dashboard bulanan/tahunan, dalam Bahasa Indonesia dan Inggris. Dibangun dengan React 19 dan dibungkus Capacitor supaya bisa di-install di Android. Semua data tersimpan **lokal di perangkat** dan tidak butuh server.

> **Status:** tahap 1 dari 7 (fondasi). Navigasi, pengaturan bahasa/tema, dan database lokal sudah jadi. Halaman fitur lain masih kosong.
> Detail fitur ada di [PRD](docs/superpowers/specs/2026-11-13-famfina-clone-design.md).

## Kebutuhan

- **Node.js 24**. Versinya dikunci di [`.nvmrc`](.nvmrc).
- **npm** (bawaan Node).
- Khusus untuk build APK Android: **JDK 21** dan **Android SDK**. Cara termudah adalah memasang [Android Studio](https://developer.android.com/studio). Tidak dibutuhkan untuk menjalankan aplikasi di browser.

## Menjalankan di lokal

```bash
# 1. Pakai Node versi yang benar (otomatis membaca .nvmrc)
nvm use

# 2. Install dependency (cukup sekali)
npm install

# 3. Jalankan dev server
npm run dev
```

Buka **http://localhost:5173**.

Tampilannya responsif:
- **Layar ≥ 768px** (laptop/tablet): navigasi di **sidebar kiri** dan konten melebar.
- **Layar < 768px** (HP): navigasi di **bawah** dengan tombol **+** di tengah, sama seperti di APK Android.

Untuk melihat versi HP di laptop, buka DevTools (`Cmd+Option+I`), aktifkan **Device Toolbar** (`Cmd+Shift+M`), lalu pilih ukuran HP, misalnya iPhone 14 atau Pixel 7.

### Mencoba dari HP di jaringan Wi-Fi yang sama

```bash
npm run dev -- --host
```

Lalu buka alamat `Network:` yang muncul di terminal (misalnya `http://192.168.1.10:5173`) dari browser HP.

## Perintah yang tersedia

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Dev server dengan hot reload |
| `npm test` | Menjalankan semua test (Vitest) |
| `npm run lint` | Cek kode dengan oxlint |
| `npm run build` | Cek tipe TypeScript dan build produksi ke `dist/` |
| `npm run preview` | Menjalankan hasil build `dist/` secara lokal |
| `npm run cap:sync` | Build lalu salin hasilnya ke project Android |

## Menjalankan di Android

Butuh JDK dan Android SDK (lihat [Kebutuhan](#kebutuhan)).

```bash
npm run cap:sync        # build web + salin ke android/
npx cap open android    # buka di Android Studio
```

Di Android Studio, sambungkan HP (aktifkan *USB debugging*) atau pakai emulator, lalu tekan **Run ▶**.

> ⚠️ **Penting sebelum install ke HP yang kamu pakai sehari-hari:**
> - Selalu tandatangani APK dengan **keystore yang sama**. Kalau keystore berbeda, Android memaksa uninstall dulu, dan **uninstall menghapus semua data**. File keystore dan `android/keystore.properties` sudah masuk `.gitignore`. Simpan dan backup di tempat aman.
> - Jangan ubah `appId`, `server.androidScheme`, atau `server.hostname` di [`capacitor.config.ts`](capacitor.config.ts) setelah aplikasi ter-install. Data tersimpan berdasarkan nilai-nilai itu, jadi kalau diubah, data lama tidak terbaca lagi.

## Data

- Disimpan di **IndexedDB** browser/WebView lewat [Dexie](https://dexie.org). Tidak ada request jaringan.
- Saat dijalankan di browser, data menempel pada alamat yang dibuka (`localhost:5173`). Data di browser **terpisah** dari data di HP.
- Untuk mengosongkan data saat development: DevTools → **Application** → **IndexedDB** → hapus database `financial-app`, lalu reload. 13 kategori default akan dibuat ulang otomatis.

## Struktur project

```
src/
├── app/           # router, layout, bottom nav, tombol back Android
├── features/      # satu folder per fitur (summary, transactions, budgets, more, settings)
├── db/            # skema Dexie, tipe data, seed kategori default
├── i18n/          # inisialisasi i18next
├── locales/       # teks UI: id.json, en.json
├── lib/           # utilitas: format Rupiah, format tanggal
└── components/ui/ # komponen shadcn/ui
android/           # project Android (dibuat Capacitor)
docs/superpowers/  # PRD dan rencana implementasi per tahap
```

## Tech stack

React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · shadcn/ui · React Router 8 · Dexie · i18next · Capacitor 8 · Vitest + Testing Library
