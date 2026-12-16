# Kantong di Cloudflare Workers + D1

Worker menangani teks, dikte dan pembacaan struk dari APK Android. Firebase tetap mengelola login dan data transaksi. D1 hanya menyimpan UID, tanggal UTC, dan jumlah permintaan. Tidak perlu VPS, domain sendiri, Firebase Admin SDK, atau file service account.

## Kelayakan penggunaan

[Gemini 3.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite#pricing) menyediakan kuota gratis dengan batas tersendiri per project. [Ketentuan Gemini API](https://ai.google.dev/gemini-api/terms) membatasi penggunaan untuk tujuan profesional atau bisnis serta melarang pengiriman data pribadi, sensitif atau rahasia ke layanan gratis. Konten dapat ditinjau manusia. Untuk penggunaan pribadi keluarga, biarkan `KANTONG_AI_ORIGIN` kosong dan gunakan fitur lokal. Langkah publikasi di bawah hanya berlaku untuk penggunaan yang memenuhi ketentuan penyedia.

## Uji lokal

Dari root repo dengan Node.js 24 jalankan perintah berikut.

```sh
cd backend
npm ci
npm test
npx wrangler d1 migrations apply DB --local
npm run dev
```

Tes menjalankan bundle Worker di Miniflare dengan D1 sementara, kunci RSA uji dan respons Google simulasi. Tidak perlu login Cloudflare atau API key. Dev server hanya untuk pengujian. Jika diperlukan, salin `.dev.vars.example` ke `.dev.vars` untuk konfigurasi lokal. Jangan masukkan rahasia produksi. Tanpa token, `curl -i -X POST http://localhost:8787/voice` harus menghasilkan HTTP 401.

## Deployment Cloudflare

Worker [kantong-gemini](https://kantong-gemini.kantong-gemini.workers.dev/health) memakai binding DB ke D1 `kantong-quota` di APAC. GET `/health` hanya memeriksa bahwa Worker merespons. Endpoint ini tidak memanggil D1 atau Gemini. Migrasi awal sudah diterapkan. Kedua secret sudah disimpan di Cloudflare. Kunci khusus Worker dibatasi ke Gemini API. Daftar UID dan nilai kunci tidak disimpan di repo.

**Gemini aktif untuk uji terbatas APK 1.19.** `GEMINI_ENABLED` di `wrangler.jsonc` bernilai `"true"`. Hanya dua UID yang disetujui dapat memakai fitur ini. Permintaan tanpa token atau dengan token tidak valid mendapat HTTP 401. Akun di luar daftar mendapat HTTP 403. Untuk menghentikan pemrosesan, ubah nilainya menjadi `"false"` lalu deploy ulang. Saat nonaktif, permintaan dengan header Bearer mendapat HTTP 503 `AI_DISABLED` sebelum pembacaan media dan pemakaian kuota. Tes otomatis memakai data fiktif dan layanan simulasi.

Untuk memperbarui deployment yang sama, jalankan dari direktori backend setelah memeriksa akun Wrangler. Gunakan `npx wrangler login` jika sesi belum aktif. Untuk akun Cloudflare lain, buat database terpisah dan sesuaikan `database_id` terlebih dahulu.

```sh
npx wrangler whoami
npm test
npx wrangler d1 migrations apply DB --remote
npm run deploy
curl -fsS https://kantong-gemini.kantong-gemini.workers.dev/health
```

## Konfigurasi Gemini untuk penggunaan yang memenuhi syarat

```sh
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put GEMINI_ALLOWED_UIDS
```

- Masukkan [kunci Gemini](https://aistudio.google.com/apikey) yang dibatasi ke Gemini API lewat prompt Wrangler. Jangan gunakan Firebase Web API key. Periksa status free tier dan limit di AI Studio. Jangan taruh kunci di kode, APK, chat, atau VITE.
- Masukkan UID yang disetujui dari [Firebase Authentication](https://console.firebase.google.com/project/financial-app-61bf2/authentication/users), dipisahkan koma. Jalankan kembali perintah secret untuk mengganti daftar atau mencabut akses. Worker [memverifikasi token](https://firebase.google.com/docs/auth/admin/verify-id-tokens) dengan kunci publik Google untuk project `financial-app-61bf2`. Pencabutan sesi Firebase tidak dicek langsung.
- Salin origin HTTPS `workers.dev` dari output deploy. Uji HTTP 401 tanpa token sebelum memakai APK. Untuk build terkonfigurasi, jalankan `KANTONG_AI_ORIGIN=https://kantong-gemini.example.workers.dev npm run android:release` dari root dengan mengganti contoh host. Hanya gunakan origin milik sendiri tanpa path atau slash akhir karena APK mengirim token Firebase ke host itu.
- Uji dikte dengan contoh fiktif dan periksa draf sebelum simpan. Uji struk fiktif tanpa informasi pribadi lalu periksa nominal dan catatan di draf. Pantau CPU Worker pada media besar karena paket [Workers Free](https://developers.cloudflare.com/workers/platform/limits/) membatasi waktu CPU per request. Tes lokal tidak mengukur batas produksi.

## Kontrak dan kuota

Ketiga endpoint transaksi memerlukan `Authorization: Bearer <Firebase ID token>` dan panjang body yang diketahui. `POST /text` menerima satu transaksi dalam `text/plain` UTF-8 hingga 500 karakter (maksimal 2.000 byte). Deploy Worker yang mendukung endpoint ini sebelum membagikan APK dengan pengisian otomatis. `POST /voice` menerima audio/wav PCM16 mono 16 kHz hingga 20 detik. `POST /receipt` menerima image/jpeg yang sudah disamarkan hingga 4 MiB dan header `X-Fields` dengan subset `amountIdr,merchant,items` dipisahkan koma. Pada build pengisian otomatis, input diteruskan ke Google tanpa konfirmasi kedua. Gunakan data fiktif tanpa informasi sensitif. Worker menentukan prompt dan model. Jangan aktifkan logging isi permintaan atau token.

Kuota bawaan 20 per UID dan 80 total per hari UTC dapat diubah di `wrangler.jsonc` lalu deploy ulang. D1 memesan kuota secara atomik sebelum memanggil Gemini. Kegagalan setelah reservasi tetap terhitung. Baris lama dihapus saat reservasi hari berikutnya. HTTP 429 dapat berasal dari Worker atau Gemini. Batas lokal tidak menjamin biaya atau kuota layanan pihak ketiga.
