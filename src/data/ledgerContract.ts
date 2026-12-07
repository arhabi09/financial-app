import type { DataStore, LedgerSnapshot } from './store'
import type { Transaction } from './types'

export async function readLedger(store: DataStore, match: (snapshot: LedgerSnapshot) => boolean) {
  let latest: LedgerSnapshot | undefined
  const off = store.transactions.subscribeLedger(snapshot => { latest = snapshot })
  try {
    await vi.waitFor(() => expect(latest && match(latest)).toBe(true))
    return latest!
  } finally {
    off()
  }
}

const transfer: Transaction = {
  id: 'transfer', type: 'transfer', amount: 10000, walletId: 'a', toWalletId: 'b',
  date: '2026-01-01', note: '', createdAt: '2026-01-01', updatedAt: '2026-01-01',
}
const fee: Transaction = {
  ...transfer, id: 'fee-transfer', type: 'expense', amount: 1000, toWalletId: undefined,
  categoryId: 'default-adminFee', linkedTransferId: transfer.id,
}

export function runLedgerContract(makeStore: () => Promise<DataStore>) {
  test('transfer and fee appear together, and a stale change cannot overwrite them', async () => {
    const store = await makeStore()
    const start = await readLedger(store, s => s.items.length === 0)
    await store.transactions.commit(start.revision, { put: [transfer, fee], remove: [] })
    const saved = await readLedger(store, s => s.items.length === 2 && s.pendingIds.size === 0)
    expect(saved.items.map(item => item.id).sort()).toEqual(['fee-transfer', 'transfer'])

    const onError = vi.fn()
    const off = store.onWriteError(onError)
    await store.transactions.commit(start.revision, { put: [], remove: [transfer.id, fee.id] })
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce())
    const rejected = vi.fn()
    const stopRejected = store.transactions.subscribeRejected(rejected)
    expect(rejected).toHaveBeenLastCalledWith([
      expect.objectContaining({ change: { put: [], remove: [transfer.id, fee.id] } }),
    ])
    stopRejected()
    off()

    const current = await readLedger(store, s => s.items.length === 2 && s.pendingIds.size === 0)
    expect(current.revision).toBe(saved.revision)
    await store.transactions.commit(current.revision, { put: [], remove: [transfer.id, fee.id] })
    const deleted = await readLedger(store, s => s.items.length === 0 && s.pendingIds.size === 0)
    expect(deleted.revision).not.toBe(saved.revision)
  })
}
