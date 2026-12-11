import { useState } from 'react'
import { Link } from 'react-router'
import { motion, useMotionValueEvent, useScroll } from 'motion/react'
import { Button } from '@/components/ui/button'
import { Logo } from '@/components/brand/Logo'
import { cn } from '@/lib/utils'

const links = [
  { href: '#caminos', label: 'Para quién' },
  { href: '#como-funciona', label: 'Cómo funciona' },
  { href: '#planes', label: 'Planes' }
]

/** Se vuelve sólida al bajar y se esconde mientras bajas rápido; reaparece al subir. */
export function LandingNav () {
  const { scrollY } = useScroll()
  const [solid, setSolid] = useState(false)
  const [hidden, setHidden] = useState(false)

  useMotionValueEvent(scrollY, 'change', (current) => {
    const previous = scrollY.getPrevious() ?? 0
    setSolid(current > 24)
    setHidden(current > 600 && current > previous + 4)
    if (current < previous - 4) setHidden(false)
  })

  return (
    <motion.header
      animate={{ y: hidden ? '-110%' : '0%' }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={cn(
        'fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-300',
        solid ? 'bg-background/75 border-b backdrop-blur-xl' : 'border-b border-transparent'
      )}
    >
      <nav className='mx-auto flex h-16 max-w-6xl items-center gap-6 px-4'>
        <Logo />
        <ul className='text-muted-foreground ml-6 hidden gap-6 text-sm md:flex'>
          {links.map(link => (
            <li key={link.href}><a href={link.href} className='hover:text-foreground transition-colors'>{link.label}</a></li>
          ))}
        </ul>
        <div className='ml-auto flex items-center gap-2'>
          <Button asChild variant='ghost' size='sm' className='hidden sm:inline-flex'><Link to='/ingresar'>Ingresar</Link></Button>
          <Button asChild size='sm'><Link to='/registro'>Comenzar gratis</Link></Button>
        </div>
      </nav>
    </motion.header>
  )
}
