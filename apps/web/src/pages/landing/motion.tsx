import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { cn } from '@/lib/utils'

export const EASE = [0.22, 1, 0.36, 1] as const

/** Aparece al entrar en pantalla (una sola vez). */
export function Reveal ({ children, delay = 0, y = 28, className }: { children: ReactNode, delay?: number, y?: number, className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.7, ease: EASE, delay }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function SectionHeading ({ eyebrow, title, description, className, align = 'center' }: {
  eyebrow: string
  title: ReactNode
  description?: ReactNode
  className?: string
  align?: 'center' | 'left'
}) {
  return (
    <Reveal className={cn(align === 'center' && 'mx-auto text-center', 'max-w-2xl', className)}>
      <p className='text-primary text-sm font-medium'>{eyebrow}</p>
      <h2 className='mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-5xl'>{title}</h2>
      {description !== undefined && <p className='text-muted-foreground mt-4 text-lg text-pretty'>{description}</p>}
    </Reveal>
  )
}

/** Etiqueta para dejar claro que una cifra es ilustrativa, no un dato real. */
export function ExampleTag ({ className }: { className?: string }) {
  return (
    <span className={cn('text-muted-foreground bg-muted rounded-full px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase', className)}>
      Ejemplo
    </span>
  )
}
