import { NavLink } from 'react-router'
import { motion } from 'motion/react'
import { Logo } from '@/components/brand/Logo'
import { NAV_SECTIONS } from '@/app/navigation'
import { useCurrentUser } from '@/features/auth/useAuth'
import { cn } from '@/lib/utils'

export function Sidebar () {
  const user = useCurrentUser()

  return (
    <nav className='flex h-full flex-col gap-6 overflow-y-auto px-3 py-4' aria-label='Navegación principal'>
      <div className='px-2'>
        <Logo to='/app' />
      </div>
      {NAV_SECTIONS.map((section, index) => {
        const items = section.items.filter(item => item.adminOnly !== true || user.role === 'admin')
        if (items.length === 0) return null
        return (
          <div key={section.title ?? index} className='grid gap-0.5'>
            {section.title !== undefined && (
              <p className='text-muted-foreground px-3 pb-1 text-xs font-medium'>{section.title}</p>
            )}
            {items.map(({ label, path, icon: Icon, stage }) => (
              <NavLink
                key={path}
                to={path}
                end={path === '/app'}
                className={({ isActive }) => cn(
                  'text-sidebar-foreground hover:bg-sidebar-accent relative flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                  isActive && 'text-foreground font-medium'
                )}
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId='sidebar-active'
                        className='bg-sidebar-accent absolute inset-0 rounded-md'
                        transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                      />
                    )}
                    <Icon className={cn('relative size-4', isActive ? 'text-primary' : 'text-muted-foreground')} />
                    <span className='relative'>{label}</span>
                    {stage !== undefined && (
                      <span className='text-muted-foreground/70 relative ml-auto text-[10px] tracking-wide uppercase'>{stage}</span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        )
      })}
    </nav>
  )
}
