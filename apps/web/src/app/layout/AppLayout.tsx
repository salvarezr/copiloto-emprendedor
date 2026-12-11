import { useEffect, useState } from 'react'
import { Outlet, useLocation, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { Menu, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Logo } from '@/components/brand/Logo'
import { Sidebar } from './Sidebar'
import { CopilotPanel } from './CopilotPanel'
import { UserMenu } from './UserMenu'
import { VerifyEmailBanner } from './VerifyEmailBanner'

export function AppLayout () {
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [copilotOpen, setCopilotOpen] = useState(() => window.matchMedia('(min-width: 1280px)').matches)

  useEffect(() => { setMobileNavOpen(false) }, [location.pathname])

  // Cuenta recién creada con Google: saludar una vez y limpiar el parámetro de la URL.
  useEffect(() => {
    if (searchParams.get('bienvenida') === '1') {
      toast.success('¡Bienvenida/o! Tu cuenta quedó creada con Google.')
      searchParams.delete('bienvenida')
      setSearchParams(searchParams, { replace: true })
    }
  }, [searchParams, setSearchParams])

  return (
    <div className='bg-background flex min-h-svh'>
      {/* Sidebar escritorio */}
      <aside className='bg-sidebar border-sidebar-border sticky top-0 hidden h-svh w-64 shrink-0 border-r lg:block'>
        <Sidebar />
      </aside>

      {/* Sidebar móvil */}
      <AnimatePresence>
        {mobileNavOpen && (
          <>
            <motion.div
              className='fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] lg:hidden'
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setMobileNavOpen(false)}
            />
            <motion.aside
              className='bg-sidebar fixed inset-y-0 left-0 z-50 w-72 shadow-xl lg:hidden'
              initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            >
              <Sidebar />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className='flex min-w-0 flex-1 flex-col'>
        <header className='bg-background/80 sticky top-0 z-30 flex h-14 items-center gap-3 border-b px-4 backdrop-blur sm:px-6'>
          <Button variant='ghost' size='icon' className='lg:hidden' onClick={() => setMobileNavOpen(true)} aria-label='Abrir menú'>
            <Menu />
          </Button>
          <Logo to='/app' className='lg:hidden' />
          <div className='ml-auto flex items-center gap-2'>
            <Button variant={copilotOpen ? 'secondary' : 'outline'} size='sm' onClick={() => setCopilotOpen(v => !v)} aria-pressed={copilotOpen}>
              <Sparkles className='text-primary' />
              <span className='hidden sm:inline'>Copiloto</span>
            </Button>
            <UserMenu />
          </div>
        </header>

        <VerifyEmailBanner />

        <main className='min-w-0 flex-1 px-4 py-8 sm:px-8'>
          <AnimatePresence mode='wait'>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className='mx-auto w-full max-w-5xl'
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <CopilotPanel open={copilotOpen} onClose={() => setCopilotOpen(false)} />
    </div>
  )
}
