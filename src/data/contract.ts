import { renameCategory } from './categoryName'
import type { DataStore } from './store'
import type { Wallet } from './types'

const wallet = (over: Partial<Wallet> = {}): Wallet => ({
  id: 'w1',
  name: 'Tunai',
  type: 'cash',
  initialBalance: 100000,
  icon: 'wallet',
  color: '#22c55e',
  archived: false,
  createdAt: '2026-11-13T00:00:00.000Z',
  ...over,
})

/** Behaviour every DataStore implementation must share. */
export function runStoreContract(makeStore: () => Promise<DataStore>): void {
  let store: DataStore
  beforeEach(async () => {
    store = await makeStore()
  })

  test('profile defaults', async () => {
    expect(await store.profile.get()).toEqual({ language: 'id', theme: 'system' })
  })

  test('profile update persists and notifies', async () => {
    const seen: string[] = []
    const off = store.profile.subscribe((p) => seen.push(p.language))
    await store.profile.update({ language: 'en' })
    expect((await store.profile.get()).language).toBe('en')
    await vi.waitFor(() => expect(seen.at(-1)).toBe('en'))
    off()
  })

  test('create/get/update/remove wallet', async () => {
    const w = wallet()
    await store.wallets.create(w)
    expect(await store.wallets.get('w1')).toEqual(w)
    await store.wallets.update('w1', { name: 'BCA' })
    expect((await store.wallets.get('w1'))?.name).toBe('BCA')
    await store.wallets.remove('w1')
    expect(await store.wallets.get('w1')).toBeUndefined()
  })

  test('subscribe emits current items then changes', async () => {
    const seen: number[] = []
    const off = store.wallets.subscribe((items) => seen.push(items.length))
    await vi.waitFor(() => expect(seen[0]).toBe(0))
    await store.wallets.create(wallet())
    await vi.waitFor(() => expect(seen.at(-1)).toBe(1))
    off()
  })

  test('update with undefined deletes the field', async () => {
    await store.categories.create({
      id: 'c1',
      name: 'food',
      nameKey: 'category.food',
      type: 'expense',
      icon: 'utensils',
      color: '#f97316',
      archived: false,
      createdAt: '2026-11-13T00:00:00.000Z',
    })
    await store.categories.update('c1', { nameKey: undefined })
    const cat = await store.categories.get('c1')
    expect(cat).toBeDefined()
    expect('nameKey' in cat!).toBe(false)
  })

  test('seedDefaults creates 13 categories with fixed ids', async () => {
    await store.seedDefaults()
    let ids: string[] = []
    const off = store.categories.subscribe((items) => (ids = items.map((c) => c.id)))
    await vi.waitFor(() => expect(ids).toHaveLength(13))
    off()
    expect(ids).toContain('default-food')
    expect(ids).toContain('default-adminFee')
    expect((await store.profile.get()).seededAt).toEqual(expect.any(String))
  })

  test('seedDefaults is idempotent', async () => {
    await Promise.all([store.seedDefaults(), store.seedDefaults()])
    await store.seedDefaults()
    for (const id of ['default-food', 'default-salary']) {
      expect(await store.categories.get(id)).toBeDefined()
    }
    let count = -1
    const off = store.categories.subscribe((items) => (count = items.length))
    await vi.waitFor(() => expect(count).toBe(13))
    off()
  })

  test('seed keeps renamed category', async () => {
    await store.seedDefaults()
    await renameCategory(store, 'default-food', 'Jajan')
    await store.seedDefaults()
    const food = await store.categories.get('default-food')
    expect(food?.name).toBe('Jajan')
    expect(food && 'nameKey' in food).toBe(false)
  })
}
