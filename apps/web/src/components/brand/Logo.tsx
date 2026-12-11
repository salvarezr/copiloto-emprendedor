import { Link } from 'react-router'
import { cn } from '@/lib/utils'

export function LogoMark ({ className }: { className?: string }) {
  return (
    <svg viewBox='0 0 32 32' className={cn('size-7', className)} aria-hidden='true'>
      <defs>
        <linearGradient id='logo-g' x1='0' y1='0' x2='1' y2='1'>
          <stop offset='0' stopColor='var(--brand)' />
          <stop offset='1' stopColor='var(--brand-2)' />
        </linearGradient>
      </defs>
      <rect width='32' height='32' rx='9' fill='url(#logo-g)' />
      <path d='M9 20.5 15 9l3.2 6.2L21 12l2 8.5H9Z' fill='#fff' />
    </svg>
  )
}

export function Logo ({ to = '/', className }: { to?: string, className?: string }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2 font-semibold tracking-tight', className)}>
      <LogoMark />
      <span>Copiloto <span className='text-muted-foreground font-normal'>Emprendedor</span></span>
    </Link>
  )
}
