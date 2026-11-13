import { Outlet } from 'react-router'
import { AppNav } from './AppNav'

export function AppLayout() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-background pt-[env(safe-area-inset-top)] text-foreground md:max-w-none md:pl-60">
      <main className="flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
        <div className="md:mx-auto md:max-w-5xl md:px-4 md:py-6">
          <Outlet />
        </div>
      </main>
      <AppNav />
    </div>
  )
}
