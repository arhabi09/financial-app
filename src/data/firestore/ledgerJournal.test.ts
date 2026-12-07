import { createLedgerJournal } from './ledgerJournal'

test('a queued transaction can be recovered after recreating the journal', () => {
  const change = { put: [], remove: ['transaction'] }
  createLedgerJournal('users/alice/transactions').queue('id', change)
  const reopened = createLedgerJournal('users/alice/transactions')
  expect(reopened.queued()).toEqual([{ id: 'id', change, status: 'queued' }])
  expect(createLedgerJournal('users/bob/transactions').queued()).toEqual([])

  reopened.reject('id')
  const reloaded = createLedgerJournal('users/alice/transactions')
  const rejected = vi.fn()
  reloaded.subscribe(rejected)
  expect(rejected).toHaveBeenLastCalledWith([{ id: 'id', change, status: 'rejected' }])
  reloaded.remove('id')
  expect(rejected).toHaveBeenLastCalledWith([])
})
