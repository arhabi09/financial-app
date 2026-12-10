import { ChartPie, Ellipsis, LayoutGrid, List, Plus, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, useLocation } from 'react-router'
import { cn } from '@/lib/utils'
import { pendingDues } from '@/features/recurring/runner'
import { useRecurringData } from '@/features/recurring/useRecurring'
import { KantongBrand } from './KantongBrand'

type Tab = { to: string; labelKey: string; icon: LucideIcon; end?: boolean; paths?: string[]; badge?: number }

const leftTabs: Tab[] = [
  { to: '/', labelKey: 'nav.summary', icon: LayoutGrid, end: true, paths: ['/summary/'] },
  { to: '/transactions', labelKey: 'nav.transactions', icon: List, end: true },
]
const rightTabs: Tab[] = [
  { to: '/budgets', labelKey: 'nav.budgets', icon: ChartPie, paths: ['/goals/'] },
  { to: '/more', labelKey: 'nav.more', icon: Ellipsis, paths: ['/family'] },
]

function TabLink({ to, labelKey, icon: Icon, end, paths, badge }: Tab) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const related = paths?.some(path => pathname.startsWith(path))
  return <NavLink to={to} end={end}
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

export function AppNav({ hideOnMobile }: { hideOnMobile: boolean }) {
  const { t } = useTranslation()
  const recurring = useRecurringData().data
  const due = recurring ? pendingDues(recurring).length : 0
  return <nav aria-label={t('nav.label')} className={cn(
    'fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t bg-sidebar pb-[env(safe-area-inset-bottom)]',
    'md:inset-y-0 md:right-auto md:left-0 md:mx-0 md:w-60 md:max-w-none md:border-t-0 md:border-r md:p-4 md:pt-[calc(1rem+env(safe-area-inset-top))]',
    hideOnMobile && 'hidden md:block',
  )}>
    <Link to="/" className="mb-5 hidden rounded-lg px-2 py-1 md:inline-flex"><KantongBrand /></Link>
    <div className="flex h-[4.25rem] items-center px-2 md:h-auto md:flex-col md:items-stretch md:gap-1 md:px-0">
      {leftTabs.map(tab => <TabLink key={tab.to} {...tab} badge={tab.to === '/transactions' ? due : undefined} />)}
      <div className="flex min-w-0 flex-1 justify-center md:order-first md:mb-4 md:flex-none">
        <Link to="/transactions/new" aria-label={t('nav.add')}
          className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[0.625rem] text-muted-foreground sm:text-xs md:w-full md:flex-row md:gap-2 md:bg-primary md:text-sm md:font-semibold md:text-primary-foreground">
          <span className="grid h-10 w-12 place-items-center rounded-2xl bg-primary text-primary-foreground md:size-auto">
            <Plus className="size-6 md:size-5" aria-hidden="true" />
          </span>
          <span className="md:hidden">{t('nav.addShort')}</span>
          <span className="hidden md:inline">{t('nav.add')}</span>
        </Link>
      </div>
      {rightTabs.map(tab => <TabLink key={tab.to} {...tab} />)}
    </div>
  </nav>
}
