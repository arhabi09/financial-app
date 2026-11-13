import { createContext, useContext, type ReactNode } from 'react'
import type { DataStore } from './store'

const StoreContext = createContext<DataStore | null>(null)

export function StoreProvider({ store, children }: { store: DataStore; children: ReactNode }) {
  return <StoreContext value={store}>{children}</StoreContext>
}

/** The signed-in user's DataStore. Only available below RequireAuth. */
export function useStore(): DataStore {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore must be used inside <StoreProvider>')
  return store
}
