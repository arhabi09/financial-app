import { ArrowLeftRight, LayoutDashboard, Menu, PiggyBank, Plus, type LucideIcon } from 'lucide-react'
import { Link, NavLink } from 'react-router'
import { cn } from '@/lib/utils'

type Tab = { to: string; label: string; icon: LucideIcon; end?: boolean }

const leftTabs: Tab[] = [
  { to: '/', label: 'Ringkasan', icon: LayoutDashboard, end: true },
  { to: '/transactions', label: 'Transaksi', icon: ArrowLeftRight, end: true },
]
const rightTabs: Tab[] = [
  { to: '/budgets', label: 'Anggaran', icon: PiggyBank },
  { to: '/more', label: 'Lainnya', icon: Menu },
]

function TabLink({ to, label, icon: Icon, end }: Tab) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          'flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 text-xs',
          isActive ? 'text-primary font-medium' : 'text-muted-foreground',
        )
      }
    >
      <Icon className="size-5" aria-hidden="true" />
      <span>{label}</span>
    </NavLink>
  )
}

export function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 mx-auto max-w-md border-t bg-background pb-[env(safe-area-inset-bottom)]">
      <div className="flex h-16 items-center">
        {leftTabs.map((tab) => (
          <TabLink key={tab.to} {...tab} />
        ))}
        <div className="flex flex-1 justify-center">
          <Link
            to="/transactions/new"
            aria-label="Tambah transaksi"
            className="-mt-6 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg"
          >
            <Plus className="size-7" aria-hidden="true" />
          </Link>
        </div>
        {rightTabs.map((tab) => (
          <TabLink key={tab.to} {...tab} />
        ))}
      </div>
    </nav>
  )
}
