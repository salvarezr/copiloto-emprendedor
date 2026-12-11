import { Navigate, Outlet, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { FullScreenLoader } from '@/components/brand/FullScreenLoader'
import { useMe } from './useAuth'

export function RequireAuth () {
  const location = useLocation()
  const { data, error, isPending, refetch } = useMe()

  if (isPending) return <FullScreenLoader />
  if (error?.status === 401) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/ingresar?next=${next}`} replace />
  }
  if (error !== null || data === undefined) {
    return (
      <div className='flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center'>
        <p className='text-muted-foreground max-w-sm'>{error?.message ?? 'No pudimos cargar tu cuenta.'}</p>
        <Button variant='outline' onClick={() => { void refetch() }}>Reintentar</Button>
      </div>
    )
  }
  return <Outlet />
}

export function RequireAdmin () {
  const { data } = useMe()
  if (data?.role !== 'admin') return <Navigate to='/app' replace />
  return <Outlet />
}
