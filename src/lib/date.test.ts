import { formatDate } from './date'

test('long Indonesian', () => expect(formatDate('2026-11-13', 'id', 'long')).toBe('13 November 2026'))
test('long English', () => expect(formatDate('2026-11-13', 'en', 'long')).toBe('November 13, 2026'))
test('short Indonesian', () => expect(formatDate('2026-11-13', 'id', 'short')).toBe('13 Nov 2026'))
test('first day of month is not shifted by timezone', () =>
  expect(formatDate('2026-01-01', 'id', 'long')).toBe('1 Januari 2026'))
