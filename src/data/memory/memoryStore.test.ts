import { runLedgerContract } from '../ledgerContract'
import { runStoreContract } from '../contract'
import { createMemoryStore } from './memoryStore'

describe('memory store contract', () => {
  runStoreContract(async () => createMemoryStore())
})

test('subscribePending reports configured value', () => {
  const seen: boolean[] = []
  createMemoryStore({ pending: true }).subscribePending((p) => seen.push(p))
  expect(seen).toEqual([true])
})

describe('memory transaction ledger', () => {
  runLedgerContract(async () => createMemoryStore())
})
