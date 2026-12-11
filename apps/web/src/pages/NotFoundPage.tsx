import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Logo } from '@/components/brand/Logo'

export function NotFoundPage () {
  return (
    <div className='flex min-h-svh flex-col items-center justify-center gap-6 px-4 text-center'>
      <Logo />
      <p className='font-display text-7xl italic'>404</p>
      <p className='text-muted-foreground max-w-sm'>Esta página no existe o cambió de lugar.</p>
      <Button asChild><Link to='/'>Volver al inicio</Link></Button>
    </div>
  )
}
