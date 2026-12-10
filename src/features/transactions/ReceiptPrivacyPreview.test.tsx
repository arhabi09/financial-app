import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ReceiptPrivacyPreview } from './ReceiptPrivacyPreview'

const image = 'data:image/jpeg;base64,aW5pdGlhbA=='
const nextImage = 'data:image/jpeg;base64,cmVkYWN0ZWQ='

test('lets the user zoom and continue locally without drawing on the receipt', async () => {
  const user = userEvent.setup()
  const onClose = vi.fn()
  render(<ReceiptPrivacyPreview image={image} onClose={onClose} />)

  expect(screen.getByRole('img', { name: /tersamar/i })).toHaveAttribute('src', image)
  expect(screen.queryByRole('button', { name: /kotak|gambar/i })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Perbesar' }))
  expect(screen.getByText('150%')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Perkecil' }))
  expect(screen.getByText('100%')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Lanjut secara lokal' }))
  expect(onClose).toHaveBeenCalledOnce()
})

test('requires the new preview to be visible and sends only the approved revision', async () => {
  const user = userEvent.setup()
  const onSend = vi.fn().mockResolvedValue(undefined)
  const onClose = vi.fn()
  const { rerender } = render(<ReceiptPrivacyPreview image={image} previewId="first" onSend={onSend} onClose={onClose} />)
  expect(screen.getByRole('button', { name: 'Kirim ke AI' })).toBeDisabled()
  fireEvent.load(screen.getByRole('img', { name: /tersamar/i }))
  expect(screen.getByRole('button', { name: 'Kirim ke AI' })).toBeEnabled()

  rerender(<ReceiptPrivacyPreview image={nextImage} previewId="second" onSend={onSend} onClose={onClose} />)
  const send = screen.getByRole('button', { name: 'Kirim ke AI' })
  expect(send).toBeDisabled()
  fireEvent.load(screen.getByRole('img', { name: /tersamar/i }))
  expect(onSend).not.toHaveBeenCalled()
  await user.click(send)
  expect(onSend).toHaveBeenCalledExactlyOnceWith('second')
  expect(onClose).toHaveBeenCalledOnce()
})

test('shows a quota error and keeps the local review open without retrying', async () => {
  const user = userEvent.setup()
  const onSend = vi.fn().mockRejectedValue({ code: 'AI_QUOTA' })
  render(<ReceiptPrivacyPreview image={image} previewId="first" onSend={onSend} onClose={vi.fn()} />)
  fireEvent.load(screen.getByRole('img', { name: /tersamar/i }))
  await user.click(screen.getByRole('button', { name: 'Kirim ke AI' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/kuota/i)
  expect(onSend).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: 'Lanjut secara lokal' })).toBeEnabled()
})
