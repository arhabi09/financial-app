import { formatRupiah, formatRupiahInput, parseRupiahInput, readWholeRupiah } from './money'

describe('formatRupiah', () => {
  test('zero', () => expect(formatRupiah(0)).toBe('Rp 0'))
  test('thousands separator', () => expect(formatRupiah(25000)).toBe('Rp 25.000'))
  test('millions', () => expect(formatRupiah(1250000)).toBe('Rp 1.250.000'))
  test('negative', () => expect(formatRupiah(-1250000)).toBe('-Rp 1.250.000'))
  test('very large', () => expect(formatRupiah(9_999_999_999)).toBe('Rp 9.999.999.999'))
  test('uses a plain space, not NBSP', () => expect(formatRupiah(1000)).not.toContain(' '))
})

describe('parseRupiahInput', () => {
  test('formatted text', () => expect(parseRupiahInput('Rp 25.000')).toBe(25000))
  test('empty', () => expect(parseRupiahInput('')).toBe(0))
  test('ignores decimal comma part', () => {
    expect(parseRupiahInput('Rp 25.000,00')).toBe(25000)
    expect(parseRupiahInput('25.000,50')).toBe(25000)
  })
  test('mixed junk keeps digits', () => expect(parseRupiahInput('abc12x3')).toBe(123))
})

test('Rupiah fields format comma groups and accept pasted whole amounts only', () => {
  expect(formatRupiahInput(1250000)).toBe('1,250,000')
  expect(readWholeRupiah('1,250,000')).toBe(1250000)
  expect(readWholeRupiah('Rp 1.250.000,00')).toBe(1250000)
  expect(readWholeRupiah('1.250,50')).toBeNaN()
  expect(readWholeRupiah('12.50')).toBeNaN()
  expect(readWholeRupiah('-1,000')).toBeNaN()
})
