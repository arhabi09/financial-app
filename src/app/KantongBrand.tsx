import { cn } from '@/lib/utils'

export function KantongMark({ className }: { className?: string }) {
  return <img src="/favicon.svg" alt="" width={36} height={36} className={cn('size-9 shrink-0', className)} />
}

export function KantongBrand() {
  return <span className="inline-flex items-center gap-2 text-xl font-bold tracking-tight">
    <KantongMark />
    kantong.
  </span>
}
