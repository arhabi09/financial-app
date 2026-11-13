import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '@/db/db'
import { MorePage } from './MorePage'

beforeEach(async () => {
  db.close()
  await db.delete()
  await db.open()
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia
})

test('choosing English switches the UI language', async () => {
  render(<MorePage />)
  await userEvent.click(screen.getByRole('radio', { name: 'English' }))
  expect(await screen.findByRole('heading', { level: 1, name: 'More' })).toBeInTheDocument()
  expect(screen.getByRole('radio', { name: 'English' })).toBeChecked()
})

test('choosing dark theme applies it', async () => {
  render(<MorePage />)
  await userEvent.click(screen.getByRole('radio', { name: 'Gelap' }))
  expect(document.documentElement).toHaveClass('dark')
  expect(await screen.findByRole('radio', { name: 'Gelap' })).toBeChecked()
})
