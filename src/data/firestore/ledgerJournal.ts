import type { LedgerChange, RejectedLedgerChange } from '../store'

interface JournalEntry extends RejectedLedgerChange {
  status: 'queued' | 'rejected'
}

export function createLedgerJournal(path: string) {
  const prefix = `financial-app:ledger:${path}:`
  const entries = new Map<string, JournalEntry>()
  const listeners = new Set<(items: RejectedLedgerChange[]) => void>()

  function readEntries() {
    if (typeof window === 'undefined') return
    try {
      const storage = window.localStorage
      for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index)
        if (!key?.startsWith(prefix)) continue
        const data = storage.getItem(key)
        if (!data) continue
        try {
          const entry = JSON.parse(data) as JournalEntry
          if (entry?.id && entry.change) entries.set(entry.id, entry)
        } catch {
          // Ignore a damaged entry while preserving the rest of the journal.
        }
      }
    } catch {
      // Blocked storage still allows recovery during this session.
    }
  }

  function publish(listener: (items: RejectedLedgerChange[]) => void) {
    listener([...entries.values()].filter(entry => entry.status === 'rejected'))
  }
  function emit() {
    listeners.forEach(publish)
  }

  function save(entry: JournalEntry) {
    entries.set(entry.id, entry)
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(prefix + entry.id, JSON.stringify(entry))
    } catch {
      // The in-memory copy remains available during this session.
    }
    emit()
  }

  readEntries()
  return {
    queue(id: string, change: LedgerChange) {
      save({ id, change, status: 'queued' })
    },
    reject(id: string) {
      const entry = entries.get(id)
      if (entry) save({ ...entry, status: 'rejected' })
    },
    remove(id: string) {
      entries.delete(id)
      try {
        if (typeof window !== 'undefined') window.localStorage.removeItem(prefix + id)
      } catch {
        // Storage may be blocked.
      }
      emit()
    },
    queued() {
      return [...entries.values()].filter(entry => entry.status === 'queued')
    },
    subscribe(listener: (items: RejectedLedgerChange[]) => void) {
      listeners.add(listener)
      publish(listener)
      return () => listeners.delete(listener)
    },
  }
}
