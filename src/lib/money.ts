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
