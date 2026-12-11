import { Link } from 'react-router'
import { CreditCard, LogOut, ShieldCheck } from 'lucide-react'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useCurrentUser, useLogout } from '@/features/auth/useAuth'

function initials (name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('')
}

export function UserMenu () {
  const user = useCurrentUser()
  const logout = useLogout()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className='bg-gradient-brand focus-visible:ring-ring/50 flex size-8 items-center justify-center rounded-full text-xs font-semibold text-white outline-none focus-visible:ring-[3px]'
        aria-label='Menú de la cuenta'
      >
        {initials(user.name)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-60'>
        <DropdownMenuLabel>
          <p className='truncate'>{user.name}</p>
          <p className='text-muted-foreground truncate text-xs font-normal'>{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to='/app/suscripcion'><CreditCard /> Mi suscripción</Link>
        </DropdownMenuItem>
        {user.role === 'admin' && (
          <DropdownMenuItem asChild>
            <Link to='/app/admin'><ShieldCheck /> Administración</Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant='destructive' disabled={logout.isPending} onSelect={() => logout.mutate()}>
          <LogOut /> Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
