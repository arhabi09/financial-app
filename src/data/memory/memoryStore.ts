import { buildDefaultCategories } from '../defaults'
import { DEFAULT_PROFILE, type CollectionRepo, type DataStore, type LedgerChange, type LedgerRepo, type LedgerSnapshot, type ProfileRepo, type RejectedLedgerChange, type SavingsGoalIdentity } from '../store'
import type { SavingsGoal, Transaction, UserProfile, Wallet } from '../types'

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

function createLedger(onError: (error: Error) => void) {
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

  function apply(change: LedgerChange) {
    for (const id of change.remove) items.delete(id)
    for (const item of change.put) items.set(item.id, clone(item))
    revision = crypto.randomUUID()
    listeners.forEach(listener => listener(snapshot()))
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
      apply(change)
    },
    applyAppend(expectedRevision: string | null, records: Transaction[], createReferences: () => void, conflict = 'import-stale') {
      if (expectedRevision !== revision) throw new Error(conflict)
      createReferences()
      apply({ put: records, remove: [] })
    },
  } satisfies LedgerRepo & { applyAppend: (revision: string | null, records: Transaction[], createReferences: () => void, conflict?: string) => void }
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
  const wallets = createCollection<Wallet>()
  const transactions = createLedger(error => errorHandlers.forEach(handler => handler(error)))
  const goals = createCollection<SavingsGoal>()
  const goalsBeingWritten = new Set<string>()

  async function writeGoal(goal: SavingsGoalIdentity, write: () => Promise<void>) {
    if (goalsBeingWritten.has(goal.id)) throw new Error('A goal update is in progress')
    goalsBeingWritten.add(goal.id)
    try {
      await write()
    } finally {
      goalsBeingWritten.delete(goal.id)
    }
  }

  async function requireGoal(goal: SavingsGoalIdentity) {
    if ((await goals.get(goal.id))?.generation !== goal.generation) throw new Error('The savings goal changed')
  }

  return {
    wallets,
    categories,
    transactions,
    async importTransactions(revision, data) {
      if (data.openingBalances) {
        const ids = new Set(data.transactions.flatMap(x=>x.toWalletId ? [x.walletId,x.toWalletId] : [x.walletId]))
        for (const id of ids) {
          const current = await wallets.get(id)
          if (!current || current.archived || current.initialBalance!==data.openingBalances[id]) throw new Error('import-stale')
        }
      }
      transactions.applyAppend(revision, data.transactions, () => {
        for (const wallet of data.wallets) void wallets.create(wallet)
        for (const category of data.categories) void categories.create(category)
      })
    },
    async reconcileWallet(revision, openingBalance, adjustment) {
      const wallet = await wallets.get(adjustment.walletId)
      if (!wallet || wallet.archived || wallet.initialBalance !== openingBalance) throw new Error('reconcile-stale')
      transactions.applyAppend(revision, [adjustment], () => {}, 'reconcile-stale')
    },
    budgets: createCollection(),
    goals: {
      subscribe: goals.subscribe,
      get: goals.get,
      create(goal, newWallet) {
        return writeGoal(goal, async () => {
          if (await goals.get(goal.id)) throw new Error('This wallet already has a goal')
          const existingWallet = await wallets.get(goal.walletId)
          const wallet = newWallet ?? existingWallet
          if (goal.id !== goal.walletId || wallet?.id !== goal.walletId || wallet.type !== 'savings'
            || wallet.archived || (newWallet && existingWallet)) throw new Error('Invalid savings wallet')
          if (newWallet) await wallets.create(newWallet)
          await goals.create(goal)
        })
      },
      update(goal, patch) {
        return writeGoal(goal, async () => {
          await requireGoal(goal)
          await goals.update(goal.id, patch)
        })
      },
      remove(goal) {
        return writeGoal(goal, async () => {
          await requireGoal(goal)
          await goals.remove(goal.id)
        })
      },
    },
    recurring: createCollection(),
    recurringDue: createCollection(),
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
