import { ChartPie, Ellipsis, LayoutGrid, List, Plus, Wallet, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, useLocation } from 'react-router'
import { cn } from '@/lib/utils'
import { pendingDues } from '@/features/recurring/runner'
import { useRecurringData } from '@/features/recurring/useRecurring'
import { KantongBrand } from './KantongBrand'

type Tab = { to: string; labelKey: string; icon: LucideIcon; paths?: string[]; badge?: number }

const tabs: Tab[] = [
  { to: '/transactions', labelKey: 'nav.transactions', icon: List },
  { to: '/summary', labelKey: 'nav.summary', icon: LayoutGrid },
  { to: '/wallets', labelKey: 'manage.title.wallets', icon: Wallet },
  { to: '/budgets', labelKey: 'nav.budgets', icon: ChartPie, paths: ['/goals/'] },
  { to: '/more', labelKey: 'nav.more', icon: Ellipsis, paths: ['/family'] },
]

function TabLink({ to, labelKey, icon: Icon, paths, badge }: Tab) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const related = paths?.some(path => pathname.startsWith(path))
  return <NavLink to={to}
    className={({ isActive }) => cn(
      'group flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 text-[0.625rem] sm:text-xs',
      'md:flex-none md:flex-row md:justify-start md:gap-2 md:pr-3 md:text-sm',
      isActive || related ? 'font-semibold text-primary-ink md:bg-primary-soft' : 'text-muted-foreground hover:text-foreground',
    )}>
    {({ isActive }) => <>
      <span className={cn('relative grid h-7 w-12 place-items-center rounded-full md:w-10', (isActive || related) && 'bg-primary-soft')}>
        <Icon className="size-[1.125rem]" aria-hidden="true" />
        {badge ? <span aria-hidden="true"
          className="absolute -top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[0.625rem] leading-none font-bold text-white">
          {badge > 9 ? '9+' : badge}
        </span> : null}
      </span>
      <span className="max-w-full truncate">{t(labelKey)}</span>
      {badge ? <span className="sr-only">{t('recurring.dueBadge', { count: badge })}</span> : null}
    </>}
  </NavLink>
}

export function AppNav({ secondaryPage }: { secondaryPage: boolean }) {
  const { t } = useTranslation()
  const location = useLocation()
  const recurring = useRecurringData().data
  const due = recurring ? pendingDues(recurring).length : 0
  return <>
    <nav aria-label={t('nav.label')} className={cn(
      'fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t bg-sidebar pb-[env(safe-area-inset-bottom)]',
      'md:inset-y-0 md:right-auto md:left-0 md:mx-0 md:w-60 md:max-w-none md:border-t-0 md:border-r md:p-4 md:pt-[calc(1rem+env(safe-area-inset-top))]',
      secondaryPage && 'hidden md:block',
    )}>
      <Link to="/transactions" className="mb-5 hidden rounded-lg px-2 py-1 md:inline-flex"><KantongBrand /></Link>
      <div className="flex h-[4.25rem] items-center px-2 md:h-auto md:flex-col md:items-stretch md:gap-1 md:px-0">
        {tabs.map(tab => <TabLink key={tab.to} {...tab} badge={tab.to === '/transactions' ? due : undefined} />)}
      </div>
    </nav>
    {!secondaryPage && <Link to="/transactions/new" state={{ from: location.pathname }} aria-label={t('nav.add')} title={t('nav.add')}
      className="fixed right-[max(1rem,calc(50%-13rem))] bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-20 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary active:scale-95 md:right-8 md:bottom-8">
      <Plus className="size-7" aria-hidden="true" />
    </Link>}
  </>
}
