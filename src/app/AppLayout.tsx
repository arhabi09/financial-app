import { Outlet } from 'react-router'
import { BottomNav } from './BottomNav'

export function AppLayout() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-background pt-[env(safe-area-inset-top)] text-foreground">
      <main className="flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  )
}
