import { Navigate, useLocation } from 'react-router'

export function HomeRedirect() {
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  const pathname = params.has('period') || params.has('mode') ? '/summary' : '/transactions'
  return <Navigate to={{ pathname, search }} replace />
}

export function LegacyWalletRedirect() {
  const { pathname, search } = useLocation()
  return <Navigate to={{ pathname: pathname.slice('/more'.length), search }} replace />
}
