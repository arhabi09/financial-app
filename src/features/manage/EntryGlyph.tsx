import { Tag } from 'lucide-react'
import { entryIcons } from '@/lib/entryIcons'

const palettes: Record<string, string> = {
  bank: 'bg-primary-soft text-primary-ink',
  cash: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200',
  savings: 'bg-lavender-soft text-lavender-ink',
  ewallet: 'bg-income-soft text-income-ink',
  income: 'bg-income-soft text-income-ink',
}

export function EntryGlyph({ icon, type, color }: { icon: string; type: string; color: string }) {
  const Icon = Object.hasOwn(entryIcons, icon) ? entryIcons[icon as keyof typeof entryIcons] : Tag
  return <span aria-hidden="true" className={`relative grid size-10 shrink-0 place-items-center rounded-2xl ${palettes[type] ?? 'bg-lavender-soft text-lavender-ink'}`}>
    <Icon size={19} />
    <span className="absolute right-1.5 bottom-1.5 size-1.5 rounded-full" style={{ backgroundColor: color }} />
  </span>
}
