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
          // Phone: icon over label in the bottom bar. md+: icon beside label in the sidebar.
          'flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 text-xs',
          'md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-lg md:px-3 md:text-sm',
          isActive
            ? 'font-medium text-primary md:bg-accent md:text-accent-foreground'
            : 'text-muted-foreground md:hover:bg-accent/50',
        )
      }
    >
      <Icon className="size-5" aria-hidden="true" />
      <span>{t(labelKey)}</span>
    </NavLink>
  )
}

/**
 * Single navigation for every screen size, reshaped by CSS only:
 * below md (768px) a bottom bar with a round centre "+" button;
 * from md up a left sidebar with the add button above the menu.
 */
export function AppNav() {
  const { t } = useTranslation()
  return (
    <nav
      className={cn(
        'fixed inset-x-0 bottom-0 mx-auto max-w-md border-t bg-background pb-[env(safe-area-inset-bottom)]',
        'md:inset-y-0 md:right-auto md:left-0 md:mx-0 md:w-60 md:max-w-none md:border-t-0 md:border-r md:p-4 md:pt-[calc(1rem+env(safe-area-inset-top))]',
      )}
    >
      <p className="hidden px-3 pb-4 text-lg font-semibold md:block">Financial App</p>
      <div className="flex h-16 items-center md:h-auto md:flex-col md:items-stretch md:gap-1">
        {leftTabs.map((tab) => (
          <TabLink key={tab.to} {...tab} />
        ))}
        <div className="flex flex-1 justify-center md:order-first md:mb-4 md:flex-none">
          <Link
            to="/transactions/new"
            aria-label={t('nav.add')}
            className={cn(
              '-mt-6 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg',
              'md:mt-0 md:h-11 md:w-full md:gap-2 md:rounded-lg md:text-sm md:font-medium md:shadow-none',
            )}
          >
            <Plus className="size-7 md:size-5" aria-hidden="true" />
            <span className="hidden md:inline">{t('nav.add')}</span>
          </Link>
        </div>
        {rightTabs.map((tab) => (
          <TabLink key={tab.to} {...tab} />
        ))}
      </div>
    </nav>
  )
}
