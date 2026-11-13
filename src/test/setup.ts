import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { initI18n } from '@/i18n'

beforeEach(async () => {
  await initI18n('id')
})
