import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { Calculator, Lightbulb, Megaphone } from 'lucide-react'
import { Logo } from '@/components/brand/Logo'

interface AuthShellProps {
  title: string
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
}

const highlights = [
  { icon: Lightbulb, text: 'Descubre qué vender con lo que ya sabes hacer.' },
  { icon: Calculator, text: 'Calcula tu costo real y un precio con margen.' },
  { icon: Megaphone, text: 'Publica y vende con contenido listo para usar.' }
]

/** Layout de las pantallas de cuenta: formulario a la izquierda, marca a la derecha. */
export function AuthShell ({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className='grid min-h-svh lg:grid-cols-[1fr_minmax(0,560px)]'>
      <div className='flex flex-col px-4 py-6 sm:px-10'>
        <Logo />
        <div className='flex flex-1 items-center justify-center py-10'>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className='w-full max-w-sm'
          >
            <h1 className='text-2xl font-semibold tracking-tight'>{title}</h1>
            {subtitle !== undefined && <div className='text-muted-foreground mt-2 text-sm'>{subtitle}</div>}
            <div className='mt-8'>{children}</div>
            {footer !== undefined && <div className='text-muted-foreground mt-8 text-center text-sm'>{footer}</div>}
          </motion.div>
        </div>
      </div>

      <aside className='bg-gradient-brand relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-end lg:p-12'>
        <div className='bg-grid absolute inset-0 opacity-30 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]' />
        <motion.div
          aria-hidden='true'
          className='absolute -top-24 -right-24 size-96 rounded-full bg-white/20 blur-3xl'
          animate={{ x: [0, -30, 0], y: [0, 20, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
        />
        <div className='relative text-white'>
          <p className='font-display text-5xl leading-[1.05] italic'>Tu asesora de negocios, siempre disponible.</p>
          <ul className='mt-10 space-y-4'>
            {highlights.map(({ icon: Icon, text }, index) => (
              <motion.li
                key={text}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.25 + index * 0.12, duration: 0.5 }}
                className='flex items-center gap-3 text-white/90'
              >
                <span className='flex size-9 items-center justify-center rounded-lg bg-white/15 backdrop-blur'>
                  <Icon className='size-4' />
                </span>
                {text}
              </motion.li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  )
}
