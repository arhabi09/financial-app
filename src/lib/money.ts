const thousands = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })

/** Format an integer Rupiah amount as `Rp 1.250.000` (plain space, dot thousands). */
export function formatRupiah(amount: number | bigint): string {
  return (amount < 0 ? '-' : '') + 'Rp ' + thousands.format(amount < 0 ? -amount : amount)
}

/** Whole-Rupiah value of user input: drops any decimal-comma part (`25.000,00`), keeps digits; empty is 0. */
export function parseRupiahInput(text: string): number {
  const digits = text.split(',')[0].replace(/\D/g, '')
  return digits === '' ? 0 : Number(digits)
}

const inputThousands = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

export function formatRupiahInput(amount: number): string {
  return inputThousands.format(amount)
}

/** Read whole Rupiah with comma grouping, or accept standard Indonesian grouping when pasted. */
export function readWholeRupiah(input: string): number {
  const value = input.trim().replace(/^Rp\s*/i, '')
  if (!value) return 0
  if (/^\d+$|^\d{1,3}(?:,\d{3})+$/.test(value)) return Number(value.replaceAll(',', ''))
  if (/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,0+)?$/.test(value)) {
    return Number(value.split(',')[0].replaceAll('.', ''))
  }
  return NaN
}
