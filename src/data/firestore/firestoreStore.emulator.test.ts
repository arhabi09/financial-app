import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth'
import {
  connectFirestoreEmulator,
  disableNetwork,
  enableNetwork,
  initializeFirestore,
  memoryLocalCache,
  terminate,
  type Firestore,
} from 'firebase/firestore'
import { runStoreContract } from '../contract'
import type { Wallet } from '../types'
import { createFirestoreStore } from './firestoreStore'

let app: FirebaseApp
let db: Firestore
let counter = 0

/** Fresh app + signed-in emulator user per test, so tests never share data. */
async function freshStore() {
  if (app) {
    await terminate(db)
    await deleteApp(app)
  }
  app = initializeApp({ projectId: 'demo-financial-app', apiKey: 'demo-key' }, `t${++counter}`)
  db = initializeFirestore(app, { localCache: memoryLocalCache() })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  const auth = getAuth(app)
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  const cred = await createUserWithEmailAndPassword(
    auth,
    `u${Date.now()}-${counter}@example.com`,
    'password123',
  )
  return createFirestoreStore(db, cred.user.uid)
}

afterAll(async () => {
  if (app) {
    await terminate(db)
    await deleteApp(app)
  }
})

describe('firestore store contract', () => {
  runStoreContract(freshStore)
})

const wallet: Wallet = {
  id: 'w-offline',
  name: 'Tunai',
  type: 'cash',
  initialBalance: 0,
  icon: 'wallet',
  color: '#22c55e',
  archived: false,
  createdAt: '2026-11-13T00:00:00.000Z',
}

test('create resolves while offline', async () => {
  const store = await freshStore()
  await disableNetwork(db)
  const started = Date.now()
  await expect(store.wallets.create(wallet)).resolves.toBeUndefined()
  expect(Date.now() - started).toBeLessThan(1000)
  expect(await store.wallets.get('w-offline')).toEqual(wallet)
  await enableNetwork(db)
})

test('subscribePending is true until server acks', async () => {
  const store = await freshStore()
  const seen: boolean[] = []
  const off = store.subscribePending((p) => seen.push(p))
  await disableNetwork(db)
  await store.wallets.create(wallet)
  await vi.waitFor(() => expect(seen.at(-1)).toBe(true))
  await enableNetwork(db)
  await vi.waitFor(() => expect(seen.at(-1)).toBe(false), { timeout: 10000 })
  off()
})
