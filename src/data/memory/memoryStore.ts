import { buildDefaultCategories } from '../defaults'
import { DEFAULT_PROFILE, type CollectionRepo, type DataStore, type LedgerRepo, type LedgerSnapshot, type ProfileRepo, type RejectedLedgerChange } from '../store'
import type { Transaction, UserProfile } from '../types'

const clone = <T>(value: T): T => structuredClone(value)

/** Apply a patch where `undefined` deletes the key (mirrors Firestore's deleteField). */
function applyPatch<T extends object>(target: T, patch: Partial<T>): T {
  const next = { ...target } as Record<string, unknown>
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete next[key]
    else next[key] = value
  }
  return next as T
}

function createCollection<T extends { id: string }>(): CollectionRepo<T> {
  const items = new Map<string, T>()
  const listeners = new Set<(items: T[]) => void>()
  const emit = () => {
    const snapshot = [...items.values()].map(clone)
    listeners.forEach((l) => l(snapshot))
  }
  return {
    subscribe(onChange) {
      listeners.add(onChange)
      onChange([...items.values()].map(clone))
      return () => listeners.delete(onChange)
    },
    async get(id) {
      const item = items.get(id)
      return item && clone(item)
    },
    async create(item) {
      items.set(item.id, clone(item))
      emit()
    },
    async update(id, patch) {
      const current = items.get(id)
      if (!current) throw new Error(`Not found: ${id}`)
      items.set(id, applyPatch(current, clone(patch) as Partial<T>))
      emit()
    },
    async remove(id) {
      items.delete(id)
      emit()
    },
  }
}

function createLedger(onError: (error: Error) => void): LedgerRepo {
  const items = new Map<string, Transaction>()
  const listeners = new Set<(snapshot: LedgerSnapshot) => void>()
  let revision: string | null = null
  const rejected = new Map<string, RejectedLedgerChange>()
  const rejectedListeners = new Set<(items: RejectedLedgerChange[]) => void>()
  const emitRejected = () => rejectedListeners.forEach(listener => listener([...rejected.values()]))
  const snapshot = (): LedgerSnapshot => ({
    items: [...items.values()].map(clone),
    revision,
    pendingIds: new Set(),
  })

  function subscribeLedger(onChange: (value: LedgerSnapshot) => void) {
    listeners.add(onChange)
    onChange(snapshot())
    return () => listeners.delete(onChange)
  }

  return {
    subscribeLedger,
    subscribe: (onChange) => subscribeLedger(({ items: current }) => onChange(current)),
    subscribeRejected(listener) {
      rejectedListeners.add(listener)
      listener([...rejected.values()])
      return () => rejectedListeners.delete(listener)
    },
    dismissRejected(id) {
      rejected.delete(id)
      emitRejected()
    },
    async commit(expectedRevision, change) {
      if (expectedRevision !== revision) {
        const id = crypto.randomUUID()
        rejected.set(id, { id, change: clone(change) })
        emitRejected()
        onError(new Error('Transaction history changed'))
        return
      }
      for (const id of change.remove) items.delete(id)
      for (const item of change.put) items.set(item.id, clone(item))
      revision = crypto.randomUUID()
      listeners.forEach((listener) => listener(snapshot()))
    },
  }
}

function createProfile(): ProfileRepo & { markSeeded(at: string): void; raw(): UserProfile } {
  let profile: UserProfile = { ...DEFAULT_PROFILE }
  const listeners = new Set<(p: UserProfile) => void>()
  const emit = () => listeners.forEach((l) => l({ ...profile }))
  return {
    subscribe(onChange) {
      listeners.add(onChange)
      onChange({ ...profile })
      return () => listeners.delete(onChange)
    },
    async get() {
      return { ...profile }
    },
    async update(patch) {
      profile = applyPatch(profile, patch)
      emit()
    },
    markSeeded(at) {
      profile = { ...profile, seededAt: at }
      emit()
    },
    raw: () => profile,
  }
}

/** In-memory DataStore for tests and UI work; behaves like the Firestore store. */
export function createMemoryStore(opts: { pending?: boolean } = {}): DataStore {
  const profile = createProfile()
  const errorHandlers = new Set<(error: Error) => void>()
  const categories = createCollection<import('../types').Category>()
  return {
    wallets: createCollection(),
    categories,
    transactions: createLedger((error) => errorHandlers.forEach((handler) => handler(error))),
    budgets: createCollection(),
    profile,
    async seedDefaults() {
      // Synchronous check-and-set: concurrent calls cannot both seed.
      if (profile.raw().seededAt) return
      const now = new Date().toISOString()
      profile.markSeeded(now)
      for (const cat of buildDefaultCategories(now)) await categories.create(cat)
    },
    subscribePending(onChange) {
      onChange(opts.pending ?? false)
      return () => {}
    },
    onWriteError(handler) {
      errorHandlers.add(handler)
      return () => errorHandlers.delete(handler)
    },
  }
}
