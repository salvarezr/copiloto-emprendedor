import { motion } from 'motion/react'
import type { PricingResult } from '@/services/catalog'
import { cn, formatCLP } from '@/lib/utils'

export const COST_PARTS: Array<{ key: keyof PricingResult['breakdown'], label: string, color: string }> = [
  { key: 'materials', label: 'Materiales', color: 'bg-brand' },
  { key: 'labor', label: 'Tu trabajo', color: 'bg-violet-400' },
  { key: 'packaging', label: 'Embalaje', color: 'bg-brand-2' },
  { key: 'other', label: 'Otros', color: 'bg-sky-400' },
  { key: 'fixed', label: 'Gastos fijos', color: 'bg-amber-300' }
]

/** Barra apilada del costo unitario con leyenda opcional. */
export function CostBar ({ breakdown, legend = false, className }: { breakdown: PricingResult['breakdown'], legend?: boolean, className?: string }) {
  const total = COST_PARTS.reduce((sum, p) => sum + breakdown[p.key], 0)
  const parts = COST_PARTS.filter(p => breakdown[p.key] > 0)

  return (
    <div className={className}>
      <div className='bg-muted flex h-2.5 overflow-hidden rounded-full'>
        {total > 0 && parts.map((part, i) => (
          <motion.div
            key={part.key}
            className={part.color}
            initial={{ width: 0 }}
            animate={{ width: `${(breakdown[part.key] / total) * 100}%` }}
            transition={{ duration: 0.6, delay: i * 0.06, ease: [0.22, 1, 0.36, 1] }}
          />
        ))}
      </div>
      {legend && (
        <ul className='mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2'>
          {COST_PARTS.map(part => (
            <li key={part.key} className={cn('flex items-center gap-2', breakdown[part.key] === 0 && 'opacity-50')}>
              <span className={cn('size-2.5 rounded-full', part.color)} />
              <span className='text-muted-foreground'>{part.label}</span>
              <span className='ml-auto font-medium'>{formatCLP(breakdown[part.key])}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
