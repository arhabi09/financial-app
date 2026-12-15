import { useId, type ClipboardEvent } from 'react'
import { formatRupiahInput, readWholeRupiah } from '@/lib/money'
import { Input } from './input'
import { Label } from './label'

export function RupiahInput({ label, value, onChange, large, autoFocus }: {
  label: string
  value: string
  onChange(value: string): void
  large?: boolean
  autoFocus?: boolean
}) {
  const id = useId()

  function update(input: HTMLInputElement) {
    const raw = input.value
    if (!/^\d[\d,]*$/.test(raw)) {
      onChange(raw)
      return
    }
    const numeric = Number(raw.replaceAll(',', ''))
    if (!Number.isSafeInteger(numeric)) {
      onChange(raw)
      return
    }
    const digitsAfter = raw.slice(input.selectionEnd ?? raw.length).replace(/\D/g, '').length
    const formatted = formatRupiahInput(numeric)
    onChange(formatted)
    if (digitsAfter > 0) requestAnimationFrame(() => {
      if (document.activeElement !== input || input.value !== formatted) return
      let offset = formatted.length
      let remaining = digitsAfter
      while (offset > 0 && remaining > 0) {
        if (formatted[--offset] !== ',') remaining--
      }
      input.setSelectionRange(offset, offset)
    })
  }

  function paste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault()
    const { selectionStart, selectionEnd } = event.currentTarget
    const text = event.clipboardData.getData('text').trim()
    const next = value.slice(0, selectionStart ?? 0) + text + value.slice(selectionEnd ?? value.length)
    const numeric = readWholeRupiah(next)
    onChange(next && Number.isSafeInteger(numeric) ? formatRupiahInput(numeric) : next)
  }

  return <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <div className="flex items-center gap-2">
      <span className="text-muted-foreground" aria-hidden="true">Rp</span>
      <Input id={id} inputMode="numeric" autoFocus={autoFocus} autoComplete="off" placeholder="0"
        value={value} onChange={event => update(event.currentTarget)} onPaste={paste}
        className={large ? 'h-14 text-2xl tabular-nums md:text-2xl' : 'h-11 tabular-nums'} />
    </div>
  </div>
}
