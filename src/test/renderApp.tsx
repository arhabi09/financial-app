import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from '@/app/router'
import { AuthProvider } from '@/auth/AuthProvider'
import type { AuthErrorCode, AuthUser } from '@/auth/authService'
import { createFakeAuth } from '@/auth/fakeAuth'
import type { DataStore } from '@/data/store'
import { createMemoryStore } from '@/data/memory/memoryStore'

export const TEST_USER: AuthUser = { uid: 'test-uid', email: 'owner@example.com' }

/** Render the whole app at `path` with a fake auth service and an in-memory store. */
export function renderApp(
  path: string,
  opts: { user?: AuthUser | null; failWith?: AuthErrorCode; store?: DataStore } = {},
) {
  const auth = createFakeAuth({
    user: opts.user === undefined ? TEST_USER : opts.user,
    failWith: opts.failWith,
  })
  const store = opts.store ?? createMemoryStore()
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <AuthProvider service={auth} makeStore={() => store}>
      <RouterProvider router={router} />
    </AuthProvider>,
  )
  return { router, auth, store }
}
