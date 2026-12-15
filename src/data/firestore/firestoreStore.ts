import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
  waitForPendingWrites,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Transaction as TransactionWriter,
} from 'firebase/firestore'
import { buildDefaultCategories } from '../defaults'
import { DEFAULT_PROFILE, LEDGER_REVISION_ID, type CollectionRepo, type DataStore, type LedgerImport, type LedgerRepo, type ProfileRepo, type SavingsGoalIdentity, type SavingsGoalRepo } from '../store'
import type { SavingsGoal, Transaction, UserProfile } from '../types'
import { createLedgerJournal } from './ledgerJournal'

const COLLECTIONS = ['wallets', 'categories', 'transactions', 'budgets', 'goals', 'recurring', 'recurringDue'] as const

type ErrorSink = (error: Error) => void

/** Drop undefined keys (Firestore rejects them on create). */
function withoutUndefined(data: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined))
}

/** Map undefined → deleteField() for partial updates. */
function toUpdate(patch: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(patch).map(([k, v]) => [k, v === undefined ? deleteField() : v]),
  )
}

/** Read a document, falling back to the local cache when the server is unreachable. */
async function readDoc(ref: DocumentReference): Promise<DocumentSnapshot> {
  try {
    return await getDoc(ref)
  } catch {
    return getDocFromCache(ref)
  }
}

/**
 * Fire a write without waiting for the server: the local cache is updated synchronously,
 * so the UI stays responsive offline. Server rejections go to the error sink.
 */
function fireAndForget(write: Promise<void>, onError: ErrorSink): Promise<void> {
  write.catch(onError)
  return Promise.resolve()
}

function createCollectionRepo<T extends { id: string }>(
  db: Firestore,
  path: string,
  onError: ErrorSink,
): CollectionRepo<T> {
  const col = collection(db, path)
  const fromSnap = (snap: DocumentSnapshot) => ({ ...snap.data(), id: snap.id }) as T
  return {
    subscribe(onChange, onReadError) {
      return onSnapshot(
        col,
        (snap) => onChange(snap.docs.map(fromSnap)),
        onReadError ?? onError,
      )
    },
    async get(id) {
      try {
        const snap = await readDoc(doc(col, id))
        return snap.exists() ? fromSnap(snap) : undefined
      } catch {
        return undefined
      }
    },
    create(item) {
      const { id, ...data } = item
      return fireAndForget(setDoc(doc(col, id), withoutUndefined(data)), onError)
    },
    update(id, patch) {
      return fireAndForget(updateDoc(doc(col, id), toUpdate(patch as Record<string, unknown>)), onError)
    },
    remove(id) {
      return fireAndForget(deleteDoc(doc(col, id)), onError)
    },
  }
}

function createGoalsRepo(db: Firestore, base: string, onError: ErrorSink): SavingsGoalRepo {
  const goals = createCollectionRepo<SavingsGoal>(db, `${base}/goals`, onError)

  function changeGoal(goal: SavingsGoalIdentity, change: (tx: TransactionWriter, ref: DocumentReference) => void) {
    const ref = doc(db, `${base}/goals/${goal.id}`)
    return runTransaction(db, async tx => {
      const current = await tx.get(ref)
      if (current.data()?.generation !== goal.generation) throw new Error('The savings goal changed')
      change(tx, ref)
    })
  }

  return {
    subscribe: goals.subscribe,
    get: goals.get,
    async create(goal, newWallet) {
      const { id, ...payload } = goal
      const goalRef = doc(db, `${base}/goals/${id}`)
      const walletRef = doc(db, `${base}/wallets/${goal.walletId}`)
      await runTransaction(db, async tx => {
        if ((await tx.get(goalRef)).exists()) throw new Error('This wallet already has a goal')
        if (newWallet) {
          const { id: walletId, ...wallet } = newWallet
          if (walletId !== goal.walletId || (await tx.get(walletRef)).exists()) {
            throw new Error('Invalid new savings wallet')
          }
          tx.set(walletRef, wallet)
        }
        tx.set(goalRef, withoutUndefined(payload))
      })
    },
    update(goal, patch) {
      return changeGoal(goal, (tx, ref) => { tx.update(ref, toUpdate(patch)) })
    },
    remove(goal) {
      return changeGoal(goal, (tx, ref) => { tx.delete(ref) })
    },
  }
}

function createLedger(db: Firestore, path: string, onError: ErrorSink): LedgerRepo {
  const col = collection(db, path)
  const receipt = (id: string) => doc(col.parent!, 'ledgerReceipts', id)
  const journal = createLedgerJournal(path)
  let checking = false

  async function reconcileJournal() {
    const entries = journal.queued()
    if (!entries.length || checking) return
    checking = true
    try {
      // Restored IndexedDB writes have no original commit callback after a restart.
      await waitForPendingWrites(db)
      await Promise.all(entries.map(async ({ id }) => {
        const saved = await getDocFromServer(receipt(id))
        if (saved.exists()) journal.remove(id)
        else journal.reject(id)
      }))
    } catch {
      // An unavailable server never turns a pending entry into a rejection.
    } finally {
      checking = false
    }
  }

  const subscribeLedger: LedgerRepo['subscribeLedger'] = (onChange, onReadError) =>
    onSnapshot(col, { includeMetadataChanges: true }, (snapshot) => {
      const revision = snapshot.docs.find((entry) => entry.id === LEDGER_REVISION_ID)?.data().token
      const transactions = snapshot.docs.filter((entry) => entry.id !== LEDGER_REVISION_ID)
      onChange({
        revision: typeof revision === 'string' ? revision : null,
        items: transactions.map((entry) => ({ ...entry.data(), id: entry.id }) as Transaction),
        pendingIds: new Set(transactions.filter((entry) => entry.metadata.hasPendingWrites).map((entry) => entry.id)),
      })
      if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) void reconcileJournal()
    }, onReadError ?? onError)

  return {
    subscribeLedger,
    subscribe: (onChange, onReadError) => subscribeLedger(({ items }) => onChange(items), onReadError),
    subscribeRejected(listener) {
      const off = journal.subscribe(listener)
      void reconcileJournal()
      return off
    },
    dismissRejected: journal.remove,
    commit(expectedRevision, change) {
      const token = crypto.randomUUID()
      const batch = writeBatch(db)
      batch.set(doc(col, LEDGER_REVISION_ID), { token, previous: expectedRevision })
      batch.set(receipt(token), { token })
      for (const id of change.remove) batch.delete(doc(col, id))
      for (const { id, ...fields } of change.put) batch.set(doc(col, id), withoutUndefined(fields))
      journal.queue(token, change)
      void batch.commit().then(
        () => journal.remove(token),
        (error: Error) => {
          journal.reject(token)
          onError(error)
        },
      )
      return Promise.resolve()
    },
  }
}

function createProfileRepo(ref: DocumentReference, onError: ErrorSink): ProfileRepo {
  const fromSnap = (snap: DocumentSnapshot): UserProfile => ({
    ...DEFAULT_PROFILE,
    ...(snap.data() as Partial<UserProfile> | undefined),
  })
  return {
    subscribe(onChange) {
      return onSnapshot(ref, (snap) => onChange(fromSnap(snap)), (e) => onError(e))
    },
    async get() {
      try {
        return fromSnap(await readDoc(ref))
      } catch {
        return { ...DEFAULT_PROFILE }
      }
    },
    update(patch) {
      return fireAndForget(setDoc(ref, toUpdate(patch), { merge: true }), onError)
    },
  }
}

/** DataStore backed by Firestore under `users/{uid}`. */
export function createFirestoreStore(db: Firestore, uid: string): DataStore {
  const errorHandlers = new Set<ErrorSink>()
  const onError: ErrorSink = (error) => {
    if (errorHandlers.size === 0) console.error('Firestore write failed', error)
    errorHandlers.forEach((h) => h(error))
  }
  const base = `users/${uid}`
  const profileRef = doc(db, base)

  function appendTransactions(
    expectedRevision: string | null,
    { wallets, categories, transactions, openingBalances }: LedgerImport,
    expectedWallet?: { id: string; openingBalance: number },
  ) {
    const conflict = expectedWallet ? 'reconcile-stale' : 'import-stale'
    const revision = doc(db, base, 'transactions', LEDGER_REVISION_ID)
    return runTransaction(db, async (tx) => {
      const current = await tx.get(revision)
      if ((current.data()?.token ?? null) !== expectedRevision) throw new Error(conflict)

      const newWalletIds = new Set(wallets.map(wallet => wallet.id))
      const newCategoryIds = new Set(categories.map(category => category.id))
      const walletIds = new Set(transactions.flatMap(item =>
        item.toWalletId ? [item.walletId, item.toWalletId] : [item.walletId]))
      const categoryIds = new Set(transactions.flatMap(item => item.categoryId ? [item.categoryId] : []))
      const referenced = [
        ...[...walletIds].filter(id => !newWalletIds.has(id)).map(id => doc(db, base, 'wallets', id)),
        ...[...categoryIds].filter(id => !newCategoryIds.has(id)).map(id => doc(db, base, 'categories', id)),
      ]
      const snapshots = await Promise.all(referenced.map(ref => tx.get(ref)))
      if (snapshots.some(snapshot => !snapshot.exists() || snapshot.data().archived)) throw new Error(conflict)
      if (openingBalances && snapshots.some(snapshot=>snapshot.ref.parent.id==='wallets'
        && snapshot.data()?.initialBalance!==openingBalances[snapshot.id])) throw new Error(conflict)
      if (expectedWallet) {
        const wallet = snapshots.find(snapshot => snapshot.ref.parent.id === 'wallets' && snapshot.id === expectedWallet.id)
        if (wallet?.data()?.initialBalance !== expectedWallet.openingBalance) throw new Error(conflict)
      }

      tx.set(revision, { token: crypto.randomUUID(), previous: expectedRevision })
      for (const { id, ...fields } of wallets) tx.set(doc(db, base, 'wallets', id), fields)
      for (const { id, ...fields } of categories) tx.set(doc(db, base, 'categories', id), fields)
      for (const { id, ...fields } of transactions) tx.set(doc(db, base, 'transactions', id), withoutUndefined(fields))
    })
  }

  return {
    wallets: createCollectionRepo(db, `${base}/wallets`, onError),
    categories: createCollectionRepo(db, `${base}/categories`, onError),
    transactions: createLedger(db, `${base}/transactions`, onError),
    importTransactions: appendTransactions,
    reconcileWallet(expectedRevision, openingBalance, adjustment) {
      return appendTransactions(expectedRevision, { wallets: [], categories: [], transactions: [adjustment] },
        { id: adjustment.walletId, openingBalance })
    },
    goals: createGoalsRepo(db, base, onError),
    budgets: createCollectionRepo(db, `${base}/budgets`, onError),
    recurring: createCollectionRepo(db, `${base}/recurring`, onError),
    recurringDue: createCollectionRepo(db, `${base}/recurringDue`, onError),
    profile: createProfileRepo(profileRef, onError),

    // Needs the server (transactions do not run offline); called right after sign-in.
    async seedDefaults() {
      await runTransaction(db, async (tx) => {
        const profile = await tx.get(profileRef)
        if (profile.exists() && profile.data().seededAt) return
        const now = new Date().toISOString()
        for (const { id, ...cat } of buildDefaultCategories(now)) {
          tx.set(doc(db, `${base}/categories`, id), withoutUndefined(cat))
        }
        tx.set(profileRef, { seededAt: now }, { merge: true })
      })
    },

    subscribePending(onChange) {
      const pending = new Map<string, boolean>()
      let last: boolean | undefined
      const report = (key: string, value: boolean) => {
        pending.set(key, value)
        const any = [...pending.values()].some(Boolean)
        if (any !== last) {
          last = any
          onChange(any)
        }
      }
      const offs = [
        onSnapshot(profileRef, { includeMetadataChanges: true }, (s) =>
          report('profile', s.metadata.hasPendingWrites),
        ),
        ...COLLECTIONS.map((name) =>
          onSnapshot(collection(db, `${base}/${name}`), { includeMetadataChanges: true }, (s) =>
            report(name, s.metadata.hasPendingWrites),
          ),
        ),
      ]
      return () => offs.forEach((off) => off())
    },

    onWriteError(handler) {
      errorHandlers.add(handler)
      return () => errorHandlers.delete(handler)
    },
  }
}
