# Tahap 2 — Fondasi Firebase Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ganti penyimpanan lokal (Dexie) dengan Firebase: login email/password, lapisan repository (in-memory + Firestore) dengan test kontrak bersama, seed kategori default yang aman dari duplikasi, pengaturan bahasa/tema di Firestore, aturan keamanan yang dites di emulator, dev memakai emulator, dan versi web di Firebase Hosting.

**Architecture:** UI → hook/context → interface `DataStore` (`src/data/`). Aplikasi memakai `createFirestoreStore(db, uid)`; test UI memakai `createMemoryStore()`. Kedua implementasi lulus `runStoreContract()` yang sama (Firestore dijalankan ke emulator). Auth juga lewat interface `AuthService` (Firebase vs fake). Mode `development` selalu ke emulator (`demo-financial-app`), build produksi ke project asli.

**Tech Stack:** firebase 13 (Auth + Firestore, `persistentLocalCache`), firebase-tools 15 (dev dependency, dipanggil lewat `npx firebase`), @firebase/rules-unit-testing 6, Vitest, React Testing Library. Dexie & fake-indexeddb dihapus.

**Spec:** `docs/superpowers/specs/2026-11-13-famfina-clone-design.md` (revisi 2)

## Global Constraints

- Node 24 (`nvm use`), npm. Jalankan semua perintah dari root repo.
- Nominal integer Rupiah; tanggal `YYYY-MM-DD`; `createdAt/updatedAt` string ISO.
- Struktur Firestore persis spec §8: `users/{uid}` (`language`, `theme`, `seededAt?`) + subkoleksi `wallets`, `categories`, `transactions`, `budgets`.
- Kategori default memakai ID `default-<kunci>` (mis. `default-food`, `default-adminFee`); 13 kategori sama seperti tahap 1.
- Semua teks UI lewat `t()`, ID & EN.
- **Development tidak pernah menyentuh project asli**: mode `development` memakai project `demo-financial-app` + emulator (Auth `127.0.0.1:9099`, Firestore `127.0.0.1:8080`).
- Konfigurasi asli hanya di `.env.local` (gitignored); `.env.example` di-commit.
- **Deploy apa pun ke project asli (rules/hosting) hanya setelah pemilik konfirmasi** di percakapan, dan rules hanya kalau `npm run test:emulator` lulus.
- Repository **tidak menunggu konfirmasi server**: method tulis resolve setelah perubahan masuk cache lokal, supaya UI tidak menggantung saat offline. Error tulis dari server dilaporkan lewat `onWriteError`.
- Nilai `undefined` di patch `update()` berarti **hapus field** (dipakai `renameCategory` untuk `nameKey`).

## Review Focus

1. Mencatat saat offline: `create()` Firestore tetap resolve walau jaringan mati → test `create resolves while offline` di Task 3.
2. Login pertama di perangkat kedua / seed dua kali bersamaan: kategori tidak dobel dan yang di-rename tidak tertimpa → kontrak `seedDefaults is idempotent` + `seed keeps renamed category` (Task 2, jalan juga ke Firestore di Task 3).
3. Login gagal (password salah, tanpa internet, terlalu banyak percobaan, email kosong) menampilkan pesan yang bisa dimengerti → test di Task 5.
4. Akun lain / tanpa login tidak bisa baca/tulis; nominal & saldo awal negatif atau pecahan ditolak → test aturan di Task 4.
5. Keluar saat masih ada perubahan belum tersinkron meminta konfirmasi → test di Task 6.

---

## File Structure

```
.env.example, .env.development          konfigurasi (development → emulator demo project)
firebase.json, .firebaserc, firestore.rules, firestore.indexes.json
scripts/dev-seed.mjs                    buat akun dev di emulator Auth
src/data/types.ts                       tipe domain (pindahan src/db/types.ts) + UserProfile
src/data/store.ts                       interface DataStore, CollectionRepo, ProfileRepo
src/data/defaults.ts                    DEFAULT_CATEGORIES + buildDefaultCategories (pindahan src/db/seed.ts)
src/data/categoryName.ts                getCategoryName, renameCategory(store, …)
src/data/contract.ts                    runStoreContract(makeStore)
src/data/memory/memoryStore.ts (+ .test.ts)
src/data/firebase/app.ts                inisialisasi Firebase (env, emulator, cache offline, auth persistence)
src/data/firestore/firestoreStore.ts (+ firestoreStore.emulator.test.ts)
src/data/StoreProvider.tsx              context + useStore()
src/auth/authService.ts                 interface AuthService + AuthUser + AuthErrorCode
src/auth/firebaseAuth.ts                implementasi Firebase
src/auth/fakeAuth.ts                    implementasi untuk test
src/auth/AuthProvider.tsx               context + useAuth(), RequireAuth
src/features/auth/LoginPage.tsx (+ .test.tsx)
src/features/settings/useSettings.ts    pindah ke store + localStorage mirror
src/features/more/MorePage.tsx          + bagian Akun (email, sinkron, Keluar)
src/rules/firestore.rules.emulator.test.ts
Hapus: src/db/**
```

---

### Task 1: Setup oleh pemilik (checkpoint manual)

Tugas ini **dikerjakan pemilik**. Eksekutor menampilkan langkah di bawah dalam Bahasa Indonesia, lalu **berhenti dan menunggu** sampai pemilik melapor selesai. Rahasia (API key) ditulis pemilik langsung ke `.env.local`, tidak di-paste ke chat.

- [ ] **Step 1: JDK 21.** `brew install openjdk@21`, lalu ikuti petunjuk symlink/`PATH` yang dicetak brew. Cek: `java -version` → `21.x`.
- [ ] **Step 2: Project Firebase.** console.firebase.google.com → *Add project* (Google Analytics boleh dimatikan). Catat **Project ID**.
- [ ] **Step 3: Authentication.** *Build → Authentication → Get started → Sign-in method → Email/Password → Enable*. Tab *Users → Add user* (email + password pemilik). Tab *Settings → User actions* → matikan **Enable create (sign-up)** → Save.
- [ ] **Step 4: Firestore.** *Build → Firestore Database → Create database* → lokasi **asia-southeast2 (Jakarta)** → mode **production**.
- [ ] **Step 5: Web app.** *Project settings → General → Your apps → Web (</>)* → nama `financial-app` (jangan centang Hosting di sini) → salin nilai `firebaseConfig`.
- [ ] **Step 6: `.env.local`.** Pemilik menyalin `.env.example` (dibuat eksekutor sebelum checkpoint, lihat Task 3 Step 1 — boleh dibuat lebih dulu) ke `.env.local` dan mengisi enam nilai `VITE_FIREBASE_*`.
- [ ] **Step 7: CLI.** `npx firebase login` (interaktif, di terminal pemilik), lalu sampaikan Project ID ke eksekutor.
- [ ] **Verifikasi (eksekutor):** `java -version` → 21; `npx firebase projects:list` memuat Project ID; `.env.local` ada dan memuat 6 kunci (cek nama kunci saja, **jangan tampilkan nilainya**).

### Task 2: Interface DataStore, store in-memory, test kontrak

**Files:**
- Create: `src/data/types.ts`, `src/data/store.ts`, `src/data/defaults.ts`, `src/data/categoryName.ts`, `src/data/contract.ts`, `src/data/memory/memoryStore.ts`, `src/data/memory/memoryStore.test.ts`, `src/data/categoryName.test.ts`
- (Dexie belum dihapus di sini; Task 7.)

**Interfaces:**
- Produces:
  ```ts
  // types.ts — sama dengan src/db/types.ts tahap 1, kecuali:
  export interface UserProfile { language: Language; theme: Theme; seededAt?: IsoDateTime }
  // (interface Settings + lastBackupAt dihapus)

  // store.ts
  export type Unsubscribe = () => void
  export interface CollectionRepo<T extends { id: string }> {
    subscribe(onChange: (items: T[]) => void): Unsubscribe   // dipanggil segera dengan data saat ini, lalu tiap berubah
    get(id: string): Promise<T | undefined>
    create(item: T): Promise<void>                            // id dari pemanggil
    update(id: string, patch: Partial<Omit<T, 'id'>>): Promise<void>  // undefined = hapus field
    remove(id: string): Promise<void>
  }
  export interface ProfileRepo {
    subscribe(onChange: (p: UserProfile) => void): Unsubscribe
    get(): Promise<UserProfile>                               // default { language: 'id', theme: 'system' }
    update(patch: Partial<Omit<UserProfile, 'seededAt'>>): Promise<void>
  }
  export interface DataStore {
    wallets: CollectionRepo<Wallet>; categories: CollectionRepo<Category>
    transactions: CollectionRepo<Transaction>; budgets: CollectionRepo<Budget>
    profile: ProfileRepo
    seedDefaults(): Promise<void>                             // idempoten
    subscribePending(onChange: (pending: boolean) => void): Unsubscribe
    onWriteError(handler: (e: Error) => void): Unsubscribe
  }
  // defaults.ts
  export const DEFAULT_CATEGORIES /* 13 entri, sama seperti src/db/seed.ts */
  export function buildDefaultCategories(now?: string): Category[]  // id = `default-${key}`, key = nameKey tanpa 'category.'
  // categoryName.ts
  export function getCategoryName(cat: Category, t: TFunction): string
  export function renameCategory(store: DataStore, id: string, name: string): Promise<void>
  // contract.ts
  export function runStoreContract(makeStore: () => Promise<DataStore>): void
  // memory/memoryStore.ts
  export function createMemoryStore(opts?: { pending?: boolean }): DataStore
  ```

- [ ] **Step 1: Tulis `runStoreContract`** (memanggil `describe`/`test` vitest; tiap test memakai store baru dari `makeStore()`), berisi:
  - `profile defaults` → `await store.profile.get()` sama dengan `{ language: 'id', theme: 'system' }`.
  - `profile update persists and notifies` → `update({ language: 'en' })`; `get()` → `language: 'en'`; subscriber terakhir menerima `language: 'en'`.
  - `create/get/update/remove wallet` → objek `Wallet` lengkap; `get` sama persis; `update(id, { name: 'BCA' })` → nama berubah; `remove` → `get` undefined.
  - `subscribe emits current items then changes` → subscriber pertama kali menerima `[]`, setelah `create` menerima 1 item (pakai `vi.waitFor`).
  - `update with undefined deletes the field` → kategori ber-`nameKey`, `update(id, { nameKey: undefined })` → `'nameKey' in (await get(id))` adalah `false`.
  - `seedDefaults creates 13 categories with fixed ids` → ids berisi `default-food` dan `default-adminFee`; `profile.get()` punya `seededAt`.
  - `seedDefaults is idempotent` → `await Promise.all([seedDefaults(), seedDefaults()])` lalu sekali lagi → tetap 13.
  - `seed keeps renamed category` → seed, `renameCategory(store,'default-food','Jajan')`, seed lagi → nama `'Jajan'`, tanpa `nameKey`.
- [ ] **Step 2:** `memoryStore.test.ts`: `runStoreContract(async () => createMemoryStore())` + `subscribePending reports configured value` (`createMemoryStore({ pending: true })` → callback `true`). `categoryName.test.ts`: nama default ikut bahasa (`'Makanan & Minuman'` / `'Food & Drinks'`), nama custom tetap. Jalankan `npx vitest run src/data` → FAIL (modul belum ada / stub kosong).
- [ ] **Step 3:** Implementasi `types.ts`, `store.ts`, `defaults.ts`, `categoryName.ts`, `memoryStore.ts` (Map per koleksi + set listener; salin objek saat keluar/masuk agar test tidak berbagi referensi; `seedDefaults` cek `seededAt`).
- [ ] **Step 4:** `npm test` → PASS (termasuk test lama). Commit `feat(data): datastore interface, memory store, contract tests`.

### Task 3: Inisialisasi Firebase + FirestoreStore (dites ke emulator)

**Files:**
- Create: `.env.example`, `.env.development`, `firebase.json`, `.firebaserc`, `firestore.indexes.json`, `firestore.rules` (sementara: izinkan `users/{uid}/**` untuk `request.auth.uid == uid`; diperketat di Task 4), `src/data/firebase/app.ts`, `src/data/firestore/firestoreStore.ts`, `src/data/firestore/firestoreStore.emulator.test.ts`
- Modify: `package.json`, `vite.config.ts`, `.gitignore`

**Interfaces:**
- Consumes: semua dari Task 2.
- Produces:
  - `getFirebase(): { app: FirebaseApp; db: Firestore; auth: Auth }` — singleton; `initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })`; `initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] })`; kalau `import.meta.env.VITE_USE_EMULATOR === 'true'` → `connectAuthEmulator(auth, 'http://127.0.0.1:9099')` dan `connectFirestoreEmulator(db, '127.0.0.1', 8080)`.
  - `createFirestoreStore(db: Firestore, uid: string): DataStore`
  - Script npm: `"test:emulator": "firebase emulators:exec --project demo-financial-app --only auth,firestore \"vitest run --config vitest.emulator.config.ts\""`.

- [ ] **Step 1:** Pasang `firebase` dan dev `firebase-tools @firebase/rules-unit-testing`. Buat `.env.example` (6 kunci `VITE_FIREBASE_API_KEY|AUTH_DOMAIN|PROJECT_ID|STORAGE_BUCKET|MESSAGING_SENDER_ID|APP_ID`, nilai kosong) dan `.env.development` (di-commit): `VITE_USE_EMULATOR=true`, `VITE_FIREBASE_PROJECT_ID=demo-financial-app`, `VITE_FIREBASE_API_KEY=demo-key`, `VITE_FIREBASE_AUTH_DOMAIN=demo-financial-app.firebaseapp.com`, sisanya `demo`. `.gitignore`: `.env.local`, `.env.*.local`, `.emulator-data/`, `firebase-debug.log`, `firestore-debug.log`. `.firebaserc`: `{ "projects": { "default": "<Project ID dari Task 1>" } }`. `firebase.json`: `firestore.rules`, `firestore.indexes.json`, `emulators: { auth: { port: 9099 }, firestore: { port: 8080 }, ui: { enabled: true } }`.
- [ ] **Step 2:** `vitest.emulator.config.ts` (environment `node`, include `src/**/*.emulator.test.ts`); konfigurasi vitest utama mengecualikan `*.emulator.test.ts`.
- [ ] **Step 3: Tulis test** `firestoreStore.emulator.test.ts`: app Firebase terpisah per file (`initializeApp({ projectId: 'demo-financial-app', apiKey: 'demo-key' }, 'contract')`), Firestore **tanpa** cache persisten (memory cache) agar test terisolasi, hubungkan emulator, `createUserWithEmailAndPassword` user acak per test, `runStoreContract(async () => createFirestoreStore(db, user.uid))`. Tambahan:
  - `create resolves while offline` → `await disableNetwork(db)`; `await expect(store.wallets.create(w)).resolves.toBeUndefined()` dalam 1 detik; `get` mengembalikan `w` dari cache; `enableNetwork`.
  - `subscribePending is true until server acks` → setelah `disableNetwork` + `create`, callback menerima `true`; setelah `enableNetwork`, akhirnya `false`.
- [ ] **Step 4:** `npm run test:emulator` → FAIL (store belum ada).
- [ ] **Step 5:** Implementasi `app.ts` dan `firestoreStore.ts`:
  - Path `users/${uid}/<koleksi>`; dokumen disimpan tanpa field `id` (id = doc id), dibaca kembali dengan `id`.
  - Tulis: `setDoc`/`updateDoc`/`deleteDoc` **tanpa await** server; method mengembalikan `Promise.resolve()` setelah memanggilnya, dan `.catch` diteruskan ke handler `onWriteError` (kalau tidak ada handler: `console.error`). `undefined` di patch → `deleteField()`.
  - `subscribe` → `onSnapshot(collection, { includeMetadataChanges: false })`.
  - `seedDefaults` → `runTransaction`: baca `users/{uid}`; kalau `seededAt` ada, selesai; kalau tidak, `set` 13 kategori (`buildDefaultCategories()`) + `set(users/{uid}, { seededAt }, { merge: true })`. Ini satu-satunya method yang menunggu server (butuh online; dipanggil tepat setelah login).
  - `subscribePending` → listener `includeMetadataChanges: true` di 4 koleksi + dokumen profil; `true` kalau salah satu `snapshot.metadata.hasPendingWrites`.
  - `profile.get()` → default digabung dengan data dokumen (`getDoc` dari cache dulu: `getDocFromCache` lalu fallback `getDoc`).
- [ ] **Step 6:** `npm run test:emulator` → PASS; `npm test` → PASS. Commit `feat(data): firebase init and firestore store`.

### Task 4: Aturan keamanan Firestore + test emulator

**Files:**
- Modify: `firestore.rules`, `package.json` (test:emulator juga menjalankan rules test)
- Create: `src/rules/firestore.rules.emulator.test.ts`

**Interfaces:**
- Consumes: `buildDefaultCategories` (Task 2) untuk data valid.

- [ ] **Step 1: Tulis test** (`initializeTestEnvironment({ projectId: 'demo-financial-app', firestore: { rules: readFileSync('firestore.rules','utf8') } })`, `assertSucceeds`/`assertFails`):
  - `owner can read and write own profile and subcollections` (`alice` di `users/alice`, `users/alice/wallets/w1`).
  - `other user cannot read or write` (`bob` → `users/alice/...` gagal baca & tulis).
  - `unauthenticated is denied everywhere`.
  - `paths outside users/{uid} are denied` (`/other/x`).
  - `transaction amount must be a non-negative integer` → `amount: -1` gagal, `amount: 1.5` gagal, `amount: 25000` sukses.
  - `transaction type must be income|expense|transfer` → `'gift'` gagal.
  - `wallet initialBalance must be a non-negative integer` → `1.5` gagal, `-50000` gagal, `0` dan `50000` sukses.
  - `budget amount must be a non-negative integer`.
  - `profile language must be id|en and theme light|dark|system`.
- [ ] **Step 2:** `npm run test:emulator` → FAIL (aturan sementara belum memvalidasi).
- [ ] **Step 3:** Tulis `firestore.rules`: fungsi `isOwner(uid)`; `match /users/{uid}` (profil) + `match /users/{uid}/{col}/{id}` dengan validasi per koleksi untuk `create`/`update` (`request.resource.data`); `delete` hanya cek pemilik; semua lainnya `if false`.
- [ ] **Step 4:** `npm run test:emulator` → PASS. Commit `feat(security): firestore rules with emulator tests`.

### Task 5: Auth service, layar Masuk, proteksi rute

**Files:**
- Create: `src/auth/authService.ts`, `src/auth/firebaseAuth.ts`, `src/auth/fakeAuth.ts`, `src/auth/AuthProvider.tsx`, `src/features/auth/LoginPage.tsx`, `src/features/auth/LoginPage.test.tsx`, `src/data/StoreProvider.tsx`
- Modify: `src/app/router.tsx`, `src/app/AppLayout.test.tsx` (render dengan fake auth yang sudah login + memory store), `src/main.tsx`, `src/locales/*.json`

**Interfaces:**
- Consumes: `DataStore`, `createMemoryStore`, `createFirestoreStore`, `getFirebase`.
- Produces:
  ```ts
  export interface AuthUser { uid: string; email: string }
  export type AuthErrorCode = 'invalid-credentials' | 'network' | 'too-many-requests' | 'unknown'
  export class AuthError extends Error { code: AuthErrorCode }
  export interface AuthService {
    subscribe(onChange: (user: AuthUser | null) => void): Unsubscribe
    signIn(email: string, password: string): Promise<void>   // throw AuthError
    signOut(): Promise<void>
    sendPasswordReset(email: string): Promise<void>
  }
  export function createFirebaseAuth(auth: Auth): AuthService
  // pemetaan: auth/invalid-credential|wrong-password|user-not-found|invalid-email → invalid-credentials;
  //           auth/network-request-failed → network; auth/too-many-requests → too-many-requests
  export function createFakeAuth(opts?: { user?: AuthUser | null; failWith?: AuthErrorCode }): AuthService & { resetRequests: string[] }
  export function AuthProvider(props: { service: AuthService; makeStore: (uid: string) => DataStore; children }): JSX.Element
  export function useAuth(): { user: AuthUser | null; status: 'loading' | 'signed-in' | 'signed-out'; signIn; signOut; sendPasswordReset }
  export function RequireAuth(): JSX.Element   // loading → spinner; signed-out → <Navigate to="/login" replace/>; signed-in → <StoreProvider> + <Outlet/>
  export function useStore(): DataStore
  ```
  Rute: `/login` (di luar `AppLayout`); semua rute lama di bawah `RequireAuth`. Setelah login berhasil → `/`. `/login` saat sudah login → `/`.
- Kunci i18n baru: `auth.title`, `auth.email`, `auth.password`, `auth.signIn`, `auth.forgot`, `auth.resetSent`, `auth.error.invalidCredentials`, `auth.error.network`, `auth.error.tooManyRequests`, `auth.error.unknown`, `auth.error.emailRequired`.

- [ ] **Step 1: Tulis test** `LoginPage.test.tsx` (router memori dengan `routes`, `AuthProvider` + fake auth + memory store):
  - `signed-out user is redirected to /login` → heading `'Masuk'`.
  - `successful sign-in goes to summary` → isi email/password, klik `Masuk` → heading `'Ringkasan'`.
  - `wrong password shows message` (`failWith: 'invalid-credentials'`) → teks `'Email atau password salah.'`.
  - `offline shows network message` → `'Tidak ada koneksi internet. Login pertama butuh internet.'`.
  - `too many attempts message` → `'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.'`.
  - `forgot password requires email` → klik `Lupa password?` dengan email kosong → `'Isi email dulu.'`; dengan email → `resetRequests` berisi email itu dan teks `'Link reset password sudah dikirim ke email kamu.'`.
  - `signed-in user visiting /login goes to /`.
- [ ] **Step 2:** Jalankan → FAIL.
- [ ] **Step 3:** Implementasi. `LoginPage`: form shadcn (`npx shadcn@latest add input card`), `type="email"` & `autoComplete`, tombol nonaktif saat submit, layout terpusat dan responsif. `main.tsx`: `AuthProvider` dengan `createFirebaseAuth(getFirebase().auth)` dan `makeStore = uid => createFirestoreStore(getFirebase().db, uid)`. Update `AppLayout.test.tsx` agar merender lewat helper `renderApp(path, { user })` di `src/test/renderApp.tsx` (fake auth login + memory store) — test lama tetap lulus.
- [ ] **Step 4:** `npm test` → PASS. Commit `feat(auth): email/password sign-in and protected routes`.

### Task 6: Pengaturan di Firestore, seed saat login, bagian Akun

**Files:**
- Modify: `src/features/settings/useSettings.ts` (+ test), `src/features/more/MorePage.tsx` (+ test), `src/auth/AuthProvider.tsx`, `src/main.tsx`, `src/locales/*.json`

**Interfaces:**
- Consumes: `useStore`, `useAuth`, `DataStore.profile`, `seedDefaults`, `subscribePending`.
- Produces:
  - `readLocalPrefs(): { language: Language; theme: Theme }` / `writeLocalPrefs(p)` — `localStorage` kunci `financial-app:prefs`, dibungkus try/catch, default `id`/`system`.
  - `useSettings(): { settings: UserProfile; setLanguage(l): Promise<void>; setTheme(t): Promise<void> }` — baca/tulis `store.profile`, terapkan ke i18n/tema, dan mirror ke localStorage.
  - `applyTheme(theme)` tetap.
  - Setelah login (`RequireAuth`): `await store.seedDefaults()` lalu terapkan profil (bahasa/tema) ke UI + localStorage. Kalau seed gagal karena offline: tampilkan pesan dan tombol **Coba lagi** (kunci `auth.seedFailed`).
  - Kunci i18n: `account.title`, `account.signedInAs`, `account.synced`, `account.pending`, `account.signOut`, `account.signOutPendingConfirm`, `auth.seedFailed`, `common.retry`, `common.cancel`.

- [ ] **Step 1: Tulis test:**
  - `useSettings.test.tsx` (memory store via provider): `setLanguage('en') persists to profile, i18n and localStorage`; `setTheme('dark') persists and applies`; `system theme follows prefers-color-scheme` (pertahankan dari tahap 1).
  - `MorePage.test.tsx`: pertahankan 2 test tahap 1; tambah `shows signed-in email`; `sign out without pending writes signs out immediately` → kembali ke `/login`; `sign out with pending writes asks confirmation` (`createMemoryStore({ pending: true })`) → dialog dengan teks `account.signOutPendingConfirm`; **Batal** → tetap login; konfirmasi → keluar.
  - `boot uses local prefs before login`: `writeLocalPrefs({ language: 'en', theme: 'dark' })` → render `/login` → heading `'Sign in'`.
  - `login seeds default categories`: setelah login, memory store berisi 13 kategori.
- [ ] **Step 2:** Jalankan → FAIL.
- [ ] **Step 3:** Implementasi (`npx shadcn@latest add alert-dialog` untuk konfirmasi keluar). `main.tsx`: `const prefs = readLocalPrefs(); await initI18n(prefs.language); applyTheme(prefs.theme)` — tidak lagi membaca Dexie.
- [ ] **Step 4:** `npm test` → PASS. Commit `feat(settings): profile in firestore, seed on sign-in, account section`.

### Task 7: Hapus Dexie, dev memakai emulator

**Files:**
- Delete: `src/db/` (semua), dependency `dexie`, `dexie-react-hooks`, `fake-indexeddb`
- Create: `scripts/dev-seed.mjs`
- Modify: `src/test/setup.ts`, `package.json`, `README.md`

**Interfaces:**
- Produces script npm:
  - `"dev": "firebase emulators:exec --project demo-financial-app --only auth,firestore --import .emulator-data --export-on-exit .emulator-data \"node scripts/dev-seed.mjs && vite\""`
  - `"dev:web": "vite"` (UI saja, tanpa emulator — login akan gagal; untuk kerja tampilan murni).
  - `dev-seed.mjs`: buat akun `dev@example.com` / `password123` di emulator Auth (REST `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`); kalau `EMAIL_EXISTS`, abaikan.

- [ ] **Step 1:** `grep -rn "@/db\|dexie" src` → harus kosong setelah perubahan; hapus `src/db`, uninstall paket, hapus import `fake-indexeddb/auto` dari setup test.
- [ ] **Step 2: Verifikasi:** `npm test` → PASS; `npm run build` → sukses; `npm run lint` → tanpa error baru.
- [ ] **Step 3: Verifikasi dev:** jalankan `npm run dev` di background, tunggu `http://localhost:5173` 200 dan emulator UI di `http://127.0.0.1:4000`; dengan playwright-core (Chrome terpasang, di scratchpad) login `dev@example.com`/`password123` → heading `Ringkasan`; hentikan proses. Pastikan tidak ada request ke `firestore.googleapis.com` (cek `page.on('request')`).
- [ ] **Step 4:** README: bagian *Menjalankan di lokal* → butuh JDK 21, `npm run dev` menyalakan emulator, akun dev, Emulator UI; bagian *Data* → Firestore, `.env.local`. Commit `chore: remove dexie, run dev against firebase emulators`.

### Task 8: Firebase Hosting + deploy (checkpoint konfirmasi)

**Files:**
- Modify: `firebase.json`, `package.json`, `README.md`

**Interfaces:**
- Produces script npm:
  - `"deploy": "npm run build -- --mode production && firebase deploy --only hosting"`
  - `"deploy:rules": "npm run test:emulator && firebase deploy --only firestore:rules,firestore:indexes"`
  - `firebase.json` → `hosting: { public: "dist", ignore: ["firebase.json", "**/.*"], rewrites: [{ source: "**", destination: "/index.html" }] }`.

- [ ] **Step 1:** Tambah konfigurasi & script. Verifikasi build produksi memakai project asli: `npm run build -- --mode production` lalu `grep -c "demo-financial-app" dist/assets/*.js` → `0`, dan Project ID asli muncul.
- [ ] **Step 2: Checkpoint.** Tampilkan ke pemilik apa yang akan di-deploy (rules + hosting, project ID) dan **tunggu konfirmasi**.
- [ ] **Step 3:** Setelah konfirmasi: `npm run deploy:rules` lalu `npm run deploy`. Expected: keduanya `Deploy complete!`; URL Hosting tercetak.
- [ ] **Step 4: Verifikasi live:** buka URL Hosting dengan playwright-core → layar `Masuk` tampil (tidak login dengan akun pemilik — pemilik yang mencoba sendiri).
- [ ] **Step 5:** README: bagian *Deploy* (URL, `npm run deploy`, `npm run deploy:rules`). Commit `feat: firebase hosting and deploy scripts`.

---

## Tahap berikutnya (plan terpisah)

3 Dompet & kategori · 4 Transaksi + transfer & biaya admin · 5 Anggaran · 6 Dashboard · 7 Build APK & keystore.
