import { ArrowLeftRight, LayoutDashboard, Menu, PiggyBank, Plus, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink } from 'react-router'
import { cn } from '@/lib/utils'

type Tab = { to: string; labelKey: string; icon: LucideIcon; end?: boolean }

const leftTabs: Tab[] = [
  { to: '/', labelKey: 'nav.summary', icon: LayoutDashboard, end: true },
  { to: '/transactions', labelKey: 'nav.transactions', icon: ArrowLeftRight, end: true },
]
const rightTabs: Tab[] = [
  { to: '/budgets', labelKey: 'nav.budgets', icon: PiggyBank },
  { to: '/more', labelKey: 'nav.more', icon: Menu },
]

function TabLink({ to, labelKey, icon: Icon, end }: Tab) {
  const { t } = useTranslation()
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
      <span>{t(labelKey)}</span>
    </NavLink>
  )
}

export function BottomNav() {
  const { t } = useTranslation()
  return (
    <nav className="fixed inset-x-0 bottom-0 mx-auto max-w-md border-t bg-background pb-[env(safe-area-inset-bottom)]">
      <div className="flex h-16 items-center">
        {leftTabs.map((tab) => (
          <TabLink key={tab.to} {...tab} />
        ))}
        <div className="flex flex-1 justify-center">
          <Link
            to="/transactions/new"
            aria-label={t('nav.add')}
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
