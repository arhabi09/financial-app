import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryStore } from '@/data/memory/memoryStore'
import { renderApp } from '@/test/renderApp'
import { extractOcbc } from './ocbcPdf'
import { StatementError } from './ocbcStatement'

vi.mock('./ocbcPdf', () => ({ extractOcbc: vi.fn() }))

test('an encrypted PDF needs a successful unlock, account selection, and review before saving', async () => {
  const store = createMemoryStore()
  await store.wallets.create({
    name: 'OCBC',
    id: 'ocbc',
    type: 'bank',
    archived: false,
    initialBalance: 100000,
    icon: 'wallet',
    color: '#333333',
    createdAt: '2026-01-01',
  })
  const save = vi.spyOn(store, 'importTransactions')
  const user = userEvent.setup()
  const entries = [{ date: '2026-08-01', note: 'Kopi', debit: 25000, credit: 0, balance: 75000 }]
  vi.mocked(extractOcbc)
    .mockRejectedValueOnce(new StatementError('locked'))
    .mockRejectedValueOnce(new StatementError('wrong'))
    .mockResolvedValueOnce([
      { suffix: '1234', opening: 100000, entries },
      { suffix: '9876', opening: 100000, entries },
    ])
  renderApp('/more/import', { store })
  await user.click(await screen.findByText('Mutasi bank'))
  await user.click(await screen.findByLabelText('Pilih dompet'))
  await user.click(screen.getByRole('button', { name: 'OCBC' }))
  await user.upload(
    screen.getByLabelText('Mutasi bank'),
    new File(['fake'], 'test.pdf', { type: 'application/pdf' }),
  )
  const input = await screen.findByLabelText('Password PDF e-Statement OCBC')
  expect(input).toHaveAttribute('type', 'password')
  await user.type(input, 'wrong{Enter}')
  expect(await screen.findByRole('alert')).toHaveTextContent('Password PDF salah')
  expect(input).toHaveValue('')
  await user.type(input, 'demo-only{Enter}')
  await user.selectOptions(await screen.findByLabelText('Pilih rekening OCBC'), '1')
  expect(screen.queryByLabelText('Password PDF e-Statement OCBC')).toBeNull()
  expect(screen.getByText(/••••9876/, { selector: 'p' })).toBeInTheDocument()
  await user.click(screen.getByText('Tinjau transaksi'))
  const button = await screen.findByText('Simpan 1 transaksi')
  expect(save).not.toHaveBeenCalled()
  await user.click(button)
  expect(await screen.findByText('Lihat semua')).toBeInTheDocument()
  expect(save.mock.calls[0][1].transactions).toMatchObject([
    { walletId: 'ocbc', type: 'expense', amount: 25000, date: '2026-08-01' },
  ])
  expect(JSON.stringify(save.mock.calls)).not.toContain('demo-only')
})
