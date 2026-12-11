import type { LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { Hammer } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

interface ComingSoonPageProps {
  title: string
  description: string
  stage?: string
  icon?: LucideIcon
}

export function ComingSoonPage ({ title, description, stage, icon: Icon = Hammer }: ComingSoonPageProps) {
  return (
    <div className='grid gap-8'>
      <div>
        <h1 className='text-3xl font-semibold tracking-tight'>{title}</h1>
        <p className='text-muted-foreground mt-2 max-w-2xl'>{description}</p>
      </div>
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className='flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed px-6 py-16 text-center'
      >
        <motion.span
          className='bg-accent text-accent-foreground flex size-12 items-center justify-center rounded-xl'
          animate={{ rotate: [0, -6, 6, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1.5 }}
        >
          <Icon className='size-5' />
        </motion.span>
        <p className='font-medium'>Estamos construyendo esta sección</p>
        {stage !== undefined && <Badge variant='soft'>Llega en la etapa {stage}</Badge>}
      </motion.div>
    </div>
  )
}
