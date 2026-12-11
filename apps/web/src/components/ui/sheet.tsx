import { type ReactNode, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { Button } from './button'

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  width?: string
}

/** Panel lateral (pantalla completa en el celular). Cierra con Escape o clic afuera. */
export function Sheet ({ open, onClose, title, description, children, footer, width = 'sm:max-w-2xl' }: SheetProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [open, onClose])

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className='fixed inset-0 z-50' role='dialog' aria-modal='true' aria-label={title}>
          <motion.div className='absolute inset-0 bg-black/30 backdrop-blur-[2px]' initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 40 }}
            className={`bg-background absolute inset-y-0 right-0 flex w-full flex-col shadow-2xl ${width}`}
          >
            <header className='flex items-start gap-3 border-b px-5 py-4'>
              <div className='min-w-0 flex-1'>
                <h2 className='text-lg font-semibold'>{title}</h2>
                {description !== undefined && <p className='text-muted-foreground text-sm'>{description}</p>}
              </div>
              <Button variant='ghost' size='icon' onClick={onClose} aria-label='Cerrar'><X /></Button>
            </header>
            <div className='flex-1 overflow-y-auto px-5 py-5'>{children}</div>
            {footer !== undefined && <footer className='border-t px-5 py-4'>{footer}</footer>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  )
}
