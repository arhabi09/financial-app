# Handoff Kantong

Diperbarui 16 Desember 2026. Baca dokumen ini untuk melanjutkan pengembangan dan rilis. [README](../README.md) berisi cara menjalankan proyek secara lokal. [PRD](superpowers/specs/2026-11-13-famfina-clone-design.md) mencatat rancangan awal dan riwayat pengembangan.

## Titik lanjut

| Bagian | Status saat dicek |
| --- | --- |
| Basis rilis | APK uji 1.19 dibuat dari branch `feat/direct-ai-entry` setelah [PR #30](https://github.com/arhabi09/financial-app/pull/30) digabung. |
| Web produksi | [Kantong di Firebase Hosting](https://financial-app-61bf2.web.app) · versi 1.19. Worker menyediakan endpoint teks, suara dan struk. Aturan dan indeks Firestore tetap. |
| APK uji | **1.19**, `versionCode 20`, paket `com.naufal.financialapp`. Lokasi APK di checkout utama adalah `android/app/build/outputs/apk/release/financial-app.apk`. Cadangan 1.18 ada di `financial-app-1.18.apk`. Kode versi berikutnya 21. |
| Logo K Pocket | Aset sumber di `docs/brand/`. Web memakai `public/favicon.svg` melalui `KantongBrand.tsx`. Android memakai `drawable/kantong_mark.xml`, lapisan `kantong_foreground.xml` untuk ikon adaptif dan layar pembuka, serta ikon lama untuk API 24–25 di `mipmap-anydpi/` dengan desain K yang sama. |
| Verifikasi 1.19 | Lulus 309 tes aplikasi, 41 tes emulator Firestore, 10 tes Worker dan 28 tes Android masing-masing pada `debug`, `release`, serta `aiTest`. Lint melaporkan empat peringatan Fast Refresh yang sudah ada. |
| Scan ulang dengan Gemini | Varian uji memakai Firebase AI Logic. Rilis keluarga mendukung [backend pribadi](../backend/README.md) jika origin HTTPS disetel saat build. |
| Checkout | Untuk rilis, mulai dari worktree bersih yang berbasis `origin/main`. |

APK 1.19 memiliki SHA-256 `9ea90b55f19c8b218644419c44c0c8a7b9fd89be770b1996db04bdae5d2f0b51`. Sertifikat cocok dengan APK 1.18. Instalasi pembaruan dan peluncuran 1.19 berhasil di emulator. HTML di lima rute, JS utama `index-DOWecljR.js`, CSS, modul OCBC dan worker PDF.js di Hosting identik dengan isi APK. Worker menolak permintaan tanpa token dengan HTTP 401 pada ketiga endpoint.

## Riwayat verifikasi

PR #12 diuji dengan foto asli struk Toko Kopi Tuku. Hasilnya **Rp50.000**, **6 Maret 2024**, **Toko Kopi Tuku**, dan kategori **Makanan & Minuman**. OCR browser juga diuji dengan gambar sintetis bukti bayar QRIS, transfer bank, QRIS pending, minimarket, SPBU, dan token listrik. Tiga kasus pembayaran dan transfer diuji lagi lewat galeri emulator Android. Build web, build debug Android, unit test Android, dan 125 tes aplikasi lulus. Verifikasi berikutnya setelah rilis adalah mencoba galeri dan kamera dengan APK bertanda tangan di HP fisik.

APK uji 1.18 memiliki SHA-256 `114b5612bad90c9e92ada2df2d11082f98f8024de9b52c48792ca391e071e475`. Tanda tangan sama dengan 1.17. Pembaruan 1.17 ke 1.18 dan layar masuk diverifikasi di emulator. Build memakai `KANTONG_AI_ORIGIN=https://kantong-gemini.kantong-gemini.workers.dev`. Worker aktif untuk dua UID yang disetujui. Uji sintetis Worker lokal ke Gemini menghasilkan Rp25.000 dari ucapan “beli kopi dua puluh lima ribu rupiah”. Belum diuji dari HP dengan akun terdaftar. Gunakan contoh fiktif tanpa data pribadi. Di web dan Android, tombol tambah mengambang hanya tampil di Transaksi. Halaman tambah transaksi tidak langsung memfokuskan nominal.

Verifikasi Hosting 1.18 mencakup `/`, `/transactions`, `/transactions/new`, `/wallets` dan `/more/import`. HTML, JS dan CSS utama, modul OCBC serta worker PDF.js identik dengan build lokal dan isi APK 1.18. Vite memperingatkan adanya chunk lebih dari 500 kB.

APK 1.17 memiliki SHA-256 `34c8b32893c0137ac08bbacb95b632ee13d6b364410424d1f8110b4c55b3baeb`. Sertifikat cocok dengan 1.16 reguler dan APK uji logo. Kedua jalur pembaruan berhasil di emulator. Logo tampil pada layar pembuka dan halaman masuk. HTML, favicon, JavaScript utama, dan CSS di Hosting identik dengan build APK.

APK 1.16 memiliki SHA-256 `994d501768ba3844008319552bbb14bb4a3fdafd24f2406e4748bbc281467d57`. Transaksi menjadi beranda. Navigasi utama mencakup Dompet. Pemilih dompet dan kategori mendukung pencarian. Uji Chrome mencakup konfirmasi draf, posisi daftar, gestur geser, dan batas waktu Urungkan. Tautan lama `/more/wallets` tetap diarahkan ke `/wallets`.

APK 1.15 memiliki SHA-256 `922f67b9256600f66a41eccfe399c4cb7671bac19cdf959fbb685637ff234111`. Sertifikat cocok dan pembaruan langsung dari 1.14 reguler maupun Voice Test berhasil di emulator. Halaman `/`, `/transactions/new` dan `/more/import` menyajikan bundle 1.15. Berkas utama, kedua modul OCBC dan worker PDF.js identik di Hosting dan APK.

APK 1.14 memiliki SHA-256 `abf352507e0a6bb12b4b0e32ec1592b4114615ed9a7b1995fe4e0ec7ce7908c1`. Sertifikat cocok dengan versi 1.13 dan pembaruan langsung dari 1.13 berhasil di emulator. Halaman `/` dan `/more/import` menyajikan bundle baru. Berkas utama, kedua modul OCBC, dan worker PDF.js di Hosting identik dengan yang ada dalam APK.

APK 1.13 memiliki SHA-256 `144d3685874147a361a26e1dbed18b3d2e95301fe0c398d1d12831dcc96c1fac`. Sertifikat cocok dengan versi 1.12. Pemasangan 1.12 diikuti pembaruan langsung ke 1.13 dengan `adb install -r` berhasil di emulator. Bundle di APK identik dengan berkas JavaScript live. Halaman `/`, `/transactions/new` dan `/more/import` memuat bundle yang sama.

SHA-256 file APK 1.12 adalah `23e8da8d9940ffa273ac03c580329f60ab90d3bfdc233e2aee0520573167aeb7`.

## Yang sudah dikerjakan

| Area | Hasil |
| --- | --- |
| Fondasi | React 19, TypeScript, Vite, Tailwind, Capacitor Android, Firebase Auth dan Firestore. UI Bahasa Indonesia dan Inggris, dengan format Rupiah. |
| Transaksi pribadi | Pemasukan, pengeluaran, dan transfer antardompet, termasuk biaya admin. Ada dompet, kategori, pencarian, filter, validasi saldo, serta antrean sinkronisasi untuk pencatatan pribadi. |
| Quick Add dan suara | [Panduan 1.19](../README.md#pencatatan-transaksi-di-kantong-119). Lihat `QuickAndroid.tsx`, `NaturalInput.tsx`, dan `natural.ts` di `src/features/transactions/`. Widget dan pengenalan suara memakai `QuickWidget.java` serta `QuickEntryPlugin.java`. Widget ringkas menampilkan Keluar, Masuk dan Scan. Total hanya tampil di widget lebar jika pengguna mengizinkannya. Quick Add menyediakan Ketik dan Bicara. Tunggu “Bicara sekarang” sebelum berbicara. Jika pengenalan lokal gagal, Dikte Android hanya dibuka atas pilihan pengguna karena layanan sistem bisa mengirim audio melalui internet. |
| [PDF OCBC](../README.md#impor-e-statement-ocbc-indonesia) | `src/features/import/ocbcPdf.ts` memuat PDF.js dan worker lokal saat PDF dipilih. `ocbcStatement.ts` membaca tabel IDR dan memeriksa saldo per transaksi sebelum meneruskan hasil ke pratinjau impor. Batas PDF 10 MB dan 100 halaman. PDF gambar, pecahan Rupiah dan bank lain belum didukung. |
| Mutasi bank | `src/features/import/BankImport.tsx` dan `bank.ts` menangani CSV/XLSX, pencocokan, biaya tertaut dan pratinjau saldo. ID berisi hash posisi berkas dan referensi unik per dompet. Penulisan atomik memeriksa revisi dan saldo awal. Uji ulang dengan data sintetis sebelum memakai sampel anonim dari bank. |
| Anggaran dan Ringkasan | Anggaran mingguan, bulanan, atau tanggal khusus. Ringkasan bulanan dan tahunan dengan detail Saldo Akhir, Pemasukan, dan Pengeluaran. |
| Target Tabungan | **Anggaran → Target** menautkan satu target pribadi ke satu dompet Tabungan. Progres mengikuti saldo dompet. Detail menampilkan saran setoran, estimasi, serta riwayat transfer. Setoran bisa langsung dicatat atau dijadwalkan. Membuat, mengubah, menyelesaikan, atau menghapus target memerlukan koneksi. |
| Akun dan keluarga | Daftar dan masuk via email/password, Google Sign-In dan tautkan akun Google. Dompet Keluarga punya beberapa sumber dana serta akses berbasis peran. |
| Migrasi dan saldo | Impor XLSX rekap Famfina dengan pratinjau dan deteksi duplikat. Rekonsiliasi saldo mencatat selisih sebagai penyesuaian yang memengaruhi saldo dompet dan riwayat. |
| Tampilan | Desain Kantong mobile-first, tema terang/gelap/sistem, navigasi bawah di ponsel dan sidebar di desktop. |
| Scan struk | Kamera dan galeri, Google ML Kit lokal di Android, Tesseract lokal dengan aset dari Hosting di web. Draf bisa diisi dari total, tanggal, merchant, dan saran kategori. PR #12 menambah input nominal manual saat OCR kurang jelas, pemisahan nominal dan biaya transfer, serta penanganan pembayaran pending/gagal. |

Mulai dari `src/app/router.tsx` untuk navigasi dan `src/features/` untuk fitur. Alur scan ada di `src/features/transactions/ReceiptCapture.tsx`, parsing nominal dan kategori di `receiptDraft.ts`, OCR web di `receiptOcr.ts`, serta plugin Android di `android/app/src/main/java/com/naufal/financialapp/ReceiptScannerPlugin.java`. Kode Target Tabungan ada di `src/features/goals/` dan data memakai `users/{uid}/goals/{walletId}`. Aturan akses dan indeks ada di `firestore.rules` dan `firestore.indexes.json`.

## Siapkan worktree rilis

Jalankan dari checkout utama. Contoh ini menggunakan versi 1.7. Sesuaikan nama branch dan folder dengan versi yang akan dirilis.

```bash
git fetch origin main
git worktree add -b codex/android-v1.7 "$HOME/.codex/worktrees/android-v1.7/financial-apps" origin/main
cd "$HOME/.codex/worktrees/android-v1.7/financial-apps"
git status -sb
git log -1 --oneline
nvm use
npm ci
```

- Gunakan Node sesuai `.nvmrc` dan JDK 21. Untuk Android, siapkan SDK Platform 36, Build Tools 35.0.0, dan Platform Tools.
- Letakkan `.env.local` produksi untuk project `financial-app-61bf2` di root worktree dan `google-services.json` untuk paket `com.naufal.financialapp` di `android/app/`. Ambil dari worktree rilis terakhir yang sudah terverifikasi atau dari Firebase Console. Kedua file diabaikan Git.
- Siapkan `release.p12` dan `release.password` di `~/.config/financial-app/android/`, atau arahkan `FINANCIAL_APP_SIGNING_DIR` ke lokasi keduanya. Pakai alias `financial-app` dan sertifikat rilis yang sama dengan APK sebelumnya. Simpan keystore dan password di luar repo.
- Jalankan `npx --no-install firebase login:list` untuk memeriksa akun CLI. Gunakan `npx --no-install firebase login` jika belum terautentikasi. `npm run dev` memakai project emulator `demo-financial-app` untuk tes data lokal.

## Deploy web

Untuk 1.19, Hosting dan APK memakai build produksi dari branch yang sama. Cocokkan bundle live dengan hasil build branch tersebut.

```bash
npm test
npm run build -- --mode production
rg -l 'financial-app-61bf2' dist/assets -g '*.js'
npx --no-install firebase deploy --only hosting --project financial-app-61bf2 --non-interactive
```

Cek juga bahwa `rg -l 'demo-financial-app' dist/assets -g '*.js'` tidak menghasilkan kecocokan. Jika `firestore.rules` atau `firestore.indexes.json` berubah sejak rilis sebelumnya, jalankan tes emulator dan deploy perubahan Firestore sebelum web yang bergantung padanya.

```bash
npm run test:emulator
npx --no-install firebase deploy --only firestore:rules,firestore:indexes --project financial-app-61bf2 --non-interactive
```

Untuk 1.19, deploy Worker dari direktori backend sebelum menjalankan deploy Hosting. Setelah deploy, bandingkan nama file JS di `dist/index.html` dengan HTML dari URL live. Buka **Tambah transaksi → Pilih dari galeri** dan cek hasil OCR dengan data uji.

```bash
curl --fail --silent --show-error https://financial-app-61bf2.web.app/transactions/new
```

## Build dan update APK

1. Periksa APK yang dipakai pengguna. Dalam `android/app/build.gradle`, naikkan `versionCode` dari APK sebelumnya dan tentukan `versionName`. Bandingkan nilai di `main` dengan APK yang benar-benar dipakai. Beberapa rilis sebelumnya memakai nomor versi yang hanya dicatat di worktree rilis lokal. Pertahankan paket `com.naufal.financialapp`, origin Capacitor `https://localhost`, dan keystore yang sama untuk update langsung.
2. Jalankan script yang sudah ada. Script membangun web produksi, menjalankan Capacitor sync, membangun release Android, lalu menjalankan zipalign, signing, dan verifikasi.
3. Periksa versi, paket, dan sidik jari sertifikat APK baru sebelum mengganti file unduhan yang lama.

```bash
npm run android:release

sdk_dir="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
apk="android/app/build/outputs/apk/release/financial-app.apk"
"$sdk_dir/build-tools/35.0.0/aapt" dump badging "$apk"
"$sdk_dir/build-tools/35.0.0/apksigner" verify --print-certs "$apk"
```

Bandingkan `Signer #1 certificate SHA-256 digest` dengan output `apksigner` untuk APK lama. Jika rilis dibuat dari worktree terpisah, salin APK yang sudah diverifikasi ke path unduhan di checkout utama. Untuk mengetes update di HP yang tersambung lewat USB debugging, gunakan `adb install -r`. Bisa juga pindahkan APK ke HP lalu buka file untuk memasangnya sebagai update.

```bash
"$sdk_dir/platform-tools/adb" devices
"$sdk_dir/platform-tools/adb" install -r "$apk"
```

Periksa layar masuk atau sesi yang sudah ada, lalu uji **Tambah transaksi → Foto struk** dan **Pilih dari galeri**. Pastikan nominal dan kategori bisa diedit sebelum simpan, dan aplikasi meminta jenis transaksi saat membaca bukti transfer bank. Catat commit, versi, kode versi, hasil tes perangkat, dan lokasi APK setelah rilis.


## Gemini dan batas penggunaan

Rilis Android dapat memakai [Cloudflare Workers + D1 dengan Firebase Auth](../backend/README.md) untuk dikte dan pembacaan struk. Gunakan `KANTONG_AI_ORIGIN` saat menjalankan `npm run android:release` setelah server siap. Tanpa origin, rilis tetap menggunakan pilihan lokal. Worker memeriksa UID dan kuota D1. [Ketentuan Google](https://ai.google.dev/gemini-api/terms) membatasi penggunaan API untuk tujuan profesional atau bisnis. Jangan aktifkan Gemini untuk penggunaan konsumen keluarga. Gunakan data fiktif dalam pengujian. API key hanya ada di server. Jalur ini terpisah dari varian QA di bawah.

### Pengisian otomatis di 1.19

- Di APK dengan Gemini, **Bicara** langsung merekam. Setelah suara terdeteksi, jeda dua detik atau **Stop** akan mengirim rekaman. **Batal** sebelum pengiriman membuang audio. Jika tidak ada suara selama lima detik pertama, sesi berakhir tanpa pengiriman. Durasi maksimum 20 detik.
- Teks transaksi dikirim setelah jeda dua detik atau saat menekan Enter. Pastikan Worker mendukung `POST /text`. Saat layanan gagal, parser lokal mencoba membaca teks.
- Untuk struk belanja, ML Kit membaca gambar dan aplikasi menyamarkan informasi yang terdeteksi. JPEG tersamarkan langsung dikirim tanpa pratinjau, termasuk saat total sudah terbaca. Bukti transfer, bukti QRIS, dokumen yang tidak dikenali dan gambar yang gagal disamarkan tetap lokal. Penyamaran otomatis tidak menjamin semua informasi pribadi tertutup. Hanya gunakan data uji fiktif.
- Periksa nominal, dompet dan kategori langsung di formulir. Pengguna memilih jenis transaksi jika bukti transfer ambigu dan dapat memilih kandidat nominal jika total tidak terbaca. Menyimpan tetap memerlukan tindakan pengguna.
- Web dan build tanpa Gemini mengisi draf dengan hasil pemrosesan lokal. Untuk pengujian di HP, cek jeda bicara, Stop, Batal, kuota habis, pergantian foto, dan perubahan manual selama pemrosesan.

Setelah scan diterapkan, aplikasi menghapus teks, status dan timer masukan lama. Membatalkan pilihan gambar mempertahankan teks. Dalam uji emulator dengan Firebase lokal dan server simulasi, `kopi 25rb` memberi nominal Rp25.000, kemudian scan mengosongkan teks dan memperbarui nominal ke Rp34.500. Suara sintetis dipakai untuk menguji Stop, Batal dan pengiriman setelah hening. Uji mikrofon fisik dengan akun yang diizinkan masih diperlukan.

Pengaturan **Lainnya → Kata yang ingin disamarkan** menyimpan kata per akun di perangkat. Android menutup area sensitif yang terdeteksi sebelum membuat JPEG. Gambar tetap di lapisan native sampai dikirim. Varian internal `aiTest` memakai Firebase AI Logic. Langkah berikut hanya untuk varian tersebut.

### Build APK uji dengan Gemini

Ikuti bagian **Siapkan worktree rilis** untuk versi Node, JDK, Android SDK, `.env.local`, `google-services.json`, dan keystore. Di Firebase Console, buka **AI Services → AI Logic** pada project `financial-app-61bf2` dan gunakan **Gemini Developer API**. Varian `aiTest` bisa berjalan di Spark dan menghasilkan APK yang hanya dibagikan ke penguji. Build `debug` dan `release` tanpa backend tetap memakai OCR lokal.

```bash
npm ci
npm test
npm run build -- --mode production
npx --no-install cap sync android
(cd android && ./gradlew :app:testAiTestUnitTest :app:assembleAiTest)
```

Tandatangani APK uji dengan keystore rilis jika penguji memasangnya sebagai update di atas APK Kantong yang sudah ada. Simpan hasil uji di luar folder output Gradle agar file tetap ada saat build berikutnya.

```bash
sdk_dir="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
apk_tools="$sdk_dir/build-tools/35.0.0"
signing_dir="${FINANCIAL_APP_SIGNING_DIR:-$HOME/.config/financial-app/android}"
unsigned_apk="android/app/build/outputs/apk/aiTest/app-aiTest-unsigned.apk"
stage_dir=$(mktemp -d)
apk="$stage_dir/kantong-gemini-uji.apk"

"$apk_tools/zipalign" -P 16 4 "$unsigned_apk" "$stage_dir/aligned.apk"
"$apk_tools/apksigner" sign --ks "$signing_dir/release.p12" --ks-key-alias financial-app \
  --ks-pass "file:$signing_dir/release.password" --out "$apk" "$stage_dir/aligned.apk"
"$apk_tools/apksigner" verify --print-certs "$apk"
"$sdk_dir/platform-tools/adb" install -r "$apk"
```

Buka Kantong setelah instalasi. Untuk instalasi uji baru, ambil token dari log berikut, lalu daftarkan di **App Check → Apps → aplikasi Android `com.naufal.financialapp` → Manage debug tokens**. Simpan token secara privat. Jika log kosong, tutup dan buka ulang aplikasi, lalu periksa log lagi. [Panduan App Check debug](https://firebase.google.com/docs/app-check/android/debug-provider)

```bash
"$sdk_dir/platform-tools/adb" logcat -d -s com.google.firebase.appcheck.debug.internal.DebugAppCheckProvider
```

Gunakan contoh fiktif. Pastikan struk mengisi draf otomatis dan bukti transfer diproses lokal. Jangan bagikan varian dengan token debug.
