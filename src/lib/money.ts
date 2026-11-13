const thousands = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })

/** Format an integer Rupiah amount as `Rp 1.250.000` (plain space, dot thousands). */
export function formatRupiah(amount: number): string {
  return (amount < 0 ? '-' : '') + 'Rp ' + thousands.format(Math.abs(amount))
}

/** Keep only digits from user input; empty input is 0. */
export function parseRupiahInput(text: string): number {
  const digits = text.replace(/\D/g, '')
  return digits === '' ? 0 : Number(digits)
}
