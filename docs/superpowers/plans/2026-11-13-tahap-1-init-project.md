# Tahap 1 — Init Project Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fondasi aplikasi keuangan pribadi yang bisa jalan di browser dan sudah punya platform Android Capacitor: shell mobile-first dengan bottom nav, i18n ID/EN, format Rupiah, database Dexie dengan seed kategori default, dan pengaturan bahasa/tema yang tersimpan.

**Architecture:** SPA Vite + React 19 + TypeScript. Data lokal di IndexedDB via Dexie (id string UUID, nominal integer Rupiah, tanggal string `YYYY-MM-DD`). Folder per fitur di `src/features/<fitur>`, utilitas murni di `src/lib`, database di `src/db`. Capacitor membungkus hasil build `dist/`.

**Tech Stack:** Node 24 (nvm), npm, Vite 8, React 19, TypeScript, Tailwind CSS 4 (`@tailwindcss/vite`), shadcn/ui, React Router 8, Dexie 4 + dexie-react-hooks, i18next + react-i18next, lucide-react, Vitest 5 + React Testing Library + fake-indexeddb, Capacitor 8 (Android) + `@capacitor/app`.

**Spec:** `docs/superpowers/specs/2026-11-13-famfina-clone-design.md`

## Global Constraints

- Node: `.nvmrc` berisi `24`; semua perintah dijalankan setelah `nvm use`.
- Package manager: **npm** (pnpm tidak terpasang; menggantikan pnpm di spec §7).
- Mata uang hanya IDR; nominal disimpan sebagai **integer Rupiah**.
- Format nominal: `Rp 1.250.000` (spasi biasa, titik ribuan, tanpa desimal) di kedua bahasa; negatif `-Rp 1.250.000`.
- Bahasa: `id` (default) dan `en`; semua teks UI lewat `t()`, tidak ada string UI hardcode.
- Offline 100%: tidak ada request jaringan saat runtime (font pakai system font stack).
- Mobile first: konten dibatasi `max-w-md` dan berada di tengah layar desktop; area sentuh ≥ 44px; hormati `env(safe-area-inset-*)`.
- Migrasi Dexie selalu ber-versi; tidak ada kode yang menghapus tabel.
- Capacitor `appId`: `com.naufal.financialapp`, `appName`: `Financial App` *(keputusan Claude, bisa diganti sebelum build APK pertama — setelah itu tidak boleh berubah)*.
- `android/keystore.properties` dan `*.jks`/`*.keystore` masuk `.gitignore`.

## Review Focus

1. Membuka aplikasi dua kali (atau reload) tidak boleh menggandakan kategori default → seed hanya di `db.on('populate')`; test di Task 4.
2. Ganti bahasa lalu reload → bahasa tetap; nama kategori default ikut berubah, kategori yang di-rename tidak → test di Task 4.
3. Nominal 0, negatif, dan sangat besar (`9_999_999_999`) terformat benar → test di Task 3.
4. Tombol back Android di halaman root (Ringkasan) keluar dari aplikasi, di halaman lain kembali → diverifikasi manual di Task 5 (butuh perangkat), logika dipisah ke fungsi murni yang di-test.
5. Rute tidak dikenal tidak menampilkan layar kosong → redirect ke `/`; test di Task 2.

---

## File Structure

```
.nvmrc, .gitignore, package.json, vite.config.ts, tsconfig*.json, components.json, capacitor.config.ts
index.html                          viewport-fit=cover, lang dinamis
src/main.tsx                        bootstrap: i18n, router, render
src/index.css                       Tailwind + token tema shadcn + safe-area
src/test/setup.ts                   jest-dom, fake-indexeddb, i18n test
src/app/router.tsx                  definisi rute
src/app/AppLayout.tsx               shell: <Outlet/> + BottomNav
src/app/BottomNav.tsx               4 tab + tombol tambah di tengah
src/app/backButton.ts               logika tombol back Android (murni) + listener
src/features/summary/SummaryPage.tsx         placeholder
src/features/transactions/TransactionsPage.tsx   placeholder
src/features/transactions/AddTransactionPage.tsx placeholder
src/features/budgets/BudgetsPage.tsx         placeholder
src/features/more/MorePage.tsx               placeholder + pilihan bahasa & tema
src/features/settings/useSettings.ts         baca/tulis Settings + terapkan bahasa/tema
src/i18n/index.ts                   inisialisasi i18next
src/locales/id.json, src/locales/en.json
src/lib/money.ts                    formatRupiah, parseRupiahInput
src/lib/date.ts                     formatDate per bahasa
src/db/types.ts                     tipe Wallet, Category, Transaction, Budget, Settings
src/db/db.ts                        kelas Dexie + skema v1
src/db/seed.ts                      kategori default
src/db/categoryName.ts              nama tampilan kategori
src/components/ui/*                 komponen shadcn (button, dst.)
```

---

### Task 1: Scaffold Vite + React 19 + TS + Tailwind + Vitest

**Files:**
- Create: `.nvmrc`, `.gitignore`, `package.json`, `vite.config.ts`, `tsconfig*.json`, `index.html`, `src/main.tsx`, `src/App.tsx` (sementara), `src/index.css`, `src/test/setup.ts`, `src/App.test.tsx`

**Interfaces:**
- Produces: alias impor `@/` → `src/`; `npm test` (vitest run), `npm run dev`, `npm run build`, `npm run lint`.

- [ ] **Step 1:** `git init`, buat `.nvmrc` (`24`), `nvm use`, scaffold dengan `npm create vite@latest . -- --template react-ts` (direktori sudah berisi `docs/`; pertahankan).
- [ ] **Step 2:** Pasang `tailwindcss @tailwindcss/vite`, tambahkan plugin di `vite.config.ts`, `@import "tailwindcss";` di `src/index.css`. Tambahkan alias `@` di `vite.config.ts` dan `tsconfig.app.json` (`paths: {"@/*": ["./src/*"]}`).
- [ ] **Step 3:** Pasang `vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event fake-indexeddb`. Konfigurasi `test: { environment: 'jsdom', setupFiles: ['src/test/setup.ts'], globals: true }`. `setup.ts` mengimpor `@testing-library/jest-dom/vitest` dan `fake-indexeddb/auto`. Script `"test": "vitest run"`.
- [ ] **Step 4: Tulis smoke test** `src/App.test.tsx`: render `<App/>`, `expect(screen.getByRole('main')).toBeInTheDocument()`.
- [ ] **Step 5:** Jalankan `npm test` → FAIL (App template tidak punya `<main>`). Ganti `App.tsx` jadi `<main className="min-h-dvh">…</main>`, hapus aset template Vite. `npm test` → PASS; `npm run build` → sukses.
- [ ] **Step 6:** Commit `chore: scaffold vite react 19 ts tailwind vitest`.

### Task 2: shadcn/ui + App shell, rute, bottom nav

**Files:**
- Create: `components.json`, `src/components/ui/button.tsx`, `src/lib/utils.ts`, `src/app/router.tsx`, `src/app/AppLayout.tsx`, `src/app/BottomNav.tsx`, 5 halaman placeholder (lihat File Structure)
- Modify: `src/main.tsx`, `src/index.css`, `index.html`
- Delete: `src/App.tsx`, `src/App.test.tsx`
- Test: `src/app/AppLayout.test.tsx`

**Interfaces:**
- Produces: `routes: RouteObject[]` di `src/app/router.tsx` (dipakai test via `createMemoryRouter(routes, {initialEntries})`); path: `/` (Ringkasan), `/transactions`, `/transactions/new`, `/budgets`, `/more`; `*` → `<Navigate to="/" replace/>`. Tiap halaman placeholder merender `<h1>` dengan judul dari `t()` (sementara string literal sampai Task 3 — Task 3 menggantinya).

- [ ] **Step 1:** `npx shadcn@latest init` (base color neutral, CSS variables), lalu `npx shadcn@latest add button`. Pasang `react-router lucide-react`.
- [ ] **Step 2: Tulis test** `AppLayout.test.tsx`:
  - `renders summary at /` → heading "Ringkasan" ada.
  - `bottom nav has 4 tabs and add button` → `getAllByRole('link')` berisi nama Ringkasan, Transaksi, Anggaran, Lainnya, dan tombol/link "Tambah transaksi" menuju `/transactions/new`.
  - `clicking Anggaran navigates` → setelah klik, heading "Anggaran".
  - `unknown route redirects to /` → `initialEntries: ['/xyz']` → heading "Ringkasan".
  - `active tab has aria-current="page"`.
- [ ] **Step 3:** Jalankan → FAIL. Implementasikan `AppLayout` (kolom `max-w-md mx-auto min-h-dvh`, `<main>` dengan padding bawah setinggi nav) dan `BottomNav` (`NavLink`, posisi `fixed bottom-0`, `pb-[env(safe-area-inset-bottom)]`, ikon lucide: `LayoutDashboard`, `ArrowLeftRight`, `Plus` (tombol bundar menonjol di tengah), `PiggyBank`, `Menu`). Urutan: Ringkasan, Transaksi, [+], Anggaran, Lainnya. `index.html`: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`.
- [ ] **Step 4:** `npm test` → PASS. Commit `feat: app shell with bottom navigation`.

### Task 3: i18n ID/EN + format Rupiah & tanggal

**Files:**
- Create: `src/i18n/index.ts`, `src/locales/id.json`, `src/locales/en.json`, `src/lib/money.ts`, `src/lib/money.test.ts`, `src/lib/date.ts`, `src/lib/date.test.ts`
- Modify: halaman placeholder & `BottomNav` (pakai `t()`), `src/main.tsx`, `src/test/setup.ts` (init i18n dengan `lng: 'id'`)

**Interfaces:**
- Produces:
  - `formatRupiah(amount: number): string`
  - `parseRupiahInput(text: string): number` — ambil digit saja, `''` → `0`.
  - `formatDate(isoDate: string, lang: Language, style: 'short' | 'long'): string`
  - `type Language = 'id' | 'en'` (diekspor dari `src/i18n/index.ts`)
  - `initI18n(lang: Language): Promise<void>`
  - Kunci terjemahan: `nav.summary|transactions|add|budgets|more`, `page.*`, `settings.language|theme|theme.light|theme.dark|theme.system`, `category.<key>` (lihat Task 4).

- [ ] **Step 1: Tulis test** `money.test.ts`:
  ```ts
  expect(formatRupiah(0)).toBe('Rp 0')
  expect(formatRupiah(25000)).toBe('Rp 25.000')
  expect(formatRupiah(1250000)).toBe('Rp 1.250.000')
  expect(formatRupiah(-1250000)).toBe('-Rp 1.250.000')
  expect(formatRupiah(9_999_999_999)).toBe('Rp 9.999.999.999')
  expect(parseRupiahInput('Rp 25.000')).toBe(25000)
  expect(parseRupiahInput('')).toBe(0)
  expect(parseRupiahInput('abc12x3')).toBe(123)
  ```
  `date.test.ts`: `formatDate('2026-11-13','id','long')` → `'13 November 2026'`; `formatDate('2026-11-13','en','long')` → `'November 13, 2026'`; `formatDate('2026-11-13','id','short')` → `'13 Nov 2026'`.
- [ ] **Step 2:** Jalankan → FAIL.
- [ ] **Step 3:** Implementasi. `formatRupiah`: `(amount < 0 ? '-' : '') + 'Rp ' + new Intl.NumberFormat('id-ID').format(Math.abs(amount))` — sengaja tidak pakai `style:'currency'` karena menghasilkan NBSP. `formatDate`: parse `YYYY-MM-DD` sebagai tanggal lokal (bukan UTC) lalu `Intl.DateTimeFormat` dengan locale `id-ID` / `en-US`. Pasang `i18next react-i18next`; resource diimpor statis (offline). Ganti semua string UI dengan `t()`; test Task 2 tetap lulus karena setup test memakai `id`.
- [ ] **Step 4:** `npm test` → PASS. Commit `feat: i18n id/en and rupiah/date formatting`.

### Task 4: Database Dexie, seed kategori, pengaturan bahasa & tema

**Files:**
- Create: `src/db/types.ts`, `src/db/db.ts`, `src/db/seed.ts`, `src/db/categoryName.ts`, `src/db/db.test.ts`, `src/features/settings/useSettings.ts`, `src/features/settings/useSettings.test.tsx`
- Modify: `src/features/more/MorePage.tsx` (pilihan bahasa & tema), `src/main.tsx` (baca settings sebelum render)

**Interfaces:**
- Consumes: `Language`, `initI18n` (Task 3).
- Produces (tipe sesuai spec §8; `id: string` via `crypto.randomUUID()`, tanggal `YYYY-MM-DD`, `createdAt/updatedAt` ISO string, `archived: boolean`):
  - `Wallet`, `Category { nameKey?: string }`, `Transaction`, `Budget`, `Settings { key: 'app'; language: Language; theme: 'light'|'dark'|'system'; lastBackupAt?: string }`
  - `db` (instance `AppDB extends Dexie`) dengan `version(1).stores({ wallets: 'id', categories: 'id, type', transactions: 'id, date, type, walletId, toWalletId, categoryId, linkedTransferId', budgets: 'id', settings: 'key' })` — boolean tidak di-index (IndexedDB tidak mendukung key boolean).
  - `DEFAULT_CATEGORIES: Array<{ nameKey: string; type: 'income'|'expense'; icon: string; color: string }>` — expense: `category.food`, `category.transport`, `category.shopping`, `category.bills`, `category.entertainment`, `category.health`, `category.education`, `category.adminFee`, `category.otherExpense`; income: `category.salary`, `category.bonus`, `category.gift`, `category.otherIncome`. Nama ID/EN di file locale (mis. `adminFee`: "Biaya Admin" / "Admin Fee").
  - `getCategoryName(cat: Category, t: TFunction): string` — `cat.nameKey ? t(cat.nameKey) : cat.name`.
  - `renameCategory(id: string, name: string): Promise<void>` — set `name`, hapus `nameKey`.
  - `useSettings(): { settings: Settings; setLanguage(l: Language): Promise<void>; setTheme(t: Settings['theme']): Promise<void> }`
  - `loadSettings(): Promise<Settings>` — default `{key:'app', language:'id', theme:'system'}`.

- [ ] **Step 1: Tulis test** `db.test.ts` (tiap test: `await db.delete(); await db.open()`):
  - `seeds 13 default categories on first open`.
  - `reopening does not duplicate categories` → `db.close(); await db.open()` → tetap 13.
  - `getCategoryName follows active language` → kategori `category.food`: `'Makanan & Minuman'` saat `id`, `'Food & Drinks'` saat `en`.
  - `renamed category keeps custom name` → `renameCategory(id,'Jajan')` → nama `'Jajan'` di kedua bahasa, `nameKey` undefined.
  - `loadSettings returns defaults when empty`.
  `useSettings.test.tsx`:
  - `setLanguage('en') persists and switches i18n` → `i18n.language === 'en'` dan `loadSettings()` → `language: 'en'`.
  - `setTheme('dark') adds class dark to documentElement`; `'system'` mengikuti `matchMedia('(prefers-color-scheme: dark)')` (mock).
- [ ] **Step 2:** Jalankan → FAIL.
- [ ] **Step 3:** Implementasi. Pasang `dexie dexie-react-hooks`. Seed di `db.on('populate', tx => tx.table('categories').bulkAdd(...))`. `useSettings` memakai `useLiveQuery`; `setLanguage` menulis DB, memanggil `i18n.changeLanguage`, dan set `document.documentElement.lang`. `main.tsx`: `const s = await loadSettings(); await initI18n(s.language); applyTheme(s.theme)` sebelum render. `MorePage`: dua grup pilihan (bahasa: Indonesia/English; tema: Terang/Gelap/Sistem) memakai komponen shadcn (`npx shadcn@latest add radio-group label`).
- [ ] **Step 4:** `npm test` → PASS. Commit `feat: dexie schema, default categories, language/theme settings`.

### Task 5: Capacitor Android + tombol back

**Files:**
- Create: `capacitor.config.ts`, `android/` (dihasilkan CLI), `src/app/backButton.ts`, `src/app/backButton.test.ts`
- Modify: `.gitignore`, `src/main.tsx`, `package.json` (script `cap:sync`: `npm run build && npx cap sync android`)

**Interfaces:**
- Produces: `decideBack(pathname: string, canGoBack: boolean): 'exit' | 'back'` — `'exit'` bila `pathname === '/'` atau `!canGoBack`; selain itu `'back'`. `registerBackButton(navigate: NavigateFunction): void` — no-op di web (`Capacitor.isNativePlatform() === false`).

- [ ] **Step 1: Tulis test** `backButton.test.ts`: `decideBack('/', true)` → `'exit'`; `decideBack('/budgets', true)` → `'back'`; `decideBack('/budgets', false)` → `'exit'`.
- [ ] **Step 2:** Jalankan → FAIL. Implementasi; `registerBackButton` memakai `App.addListener('backButton', ({canGoBack}) => …)` dari `@capacitor/app` (`'exit'` → `App.exitApp()`, `'back'` → `navigate(-1)`).
- [ ] **Step 3:** Pasang `@capacitor/core @capacitor/app` dan dev `@capacitor/cli @capacitor/android`. `npx cap init "Financial App" com.naufal.financialapp --web-dir dist`, lalu `npx cap add android`. Tambahkan ke `.gitignore`: `android/keystore.properties`, `*.jks`, `*.keystore`.
- [ ] **Step 4: Verifikasi:** `npm test` → PASS; `npm run cap:sync` → selesai tanpa error dan `android/app/src/main/assets/public/index.html` ada. (Build APK butuh JDK + Android SDK yang belum terpasang — tahap 7.)
- [ ] **Step 5:** Commit `feat: capacitor android platform and back button handling`.

---

## Tahap berikutnya (plan terpisah)

2 Dompet & kategori · 3 Transaksi + transfer · 4 Anggaran · 5 Dashboard · 6 Backup & pengaturan · 7 Build APK & keystore.
