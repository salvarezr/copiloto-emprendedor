import { motion } from 'motion/react'
import { Heart, MessageCircle, Send, Sparkles } from 'lucide-react'
import { formatCLP } from '@/lib/utils'
import { EASE, ExampleTag } from '../motion'

// Todas las cifras de estos visuales son ilustrativas y van marcadas como "Ejemplo".

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.09, delayChildren: 0.15 } } }
const pop = { hidden: { opacity: 0, y: 12, scale: 0.95 }, show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.45, ease: EASE } } }

function VisualHeader ({ title }: { title: string }) {
  return (
    <div className='mb-6 flex items-center gap-2'>
      <Sparkles className='text-primary size-4' />
      <p className='text-sm font-medium'>{title}</p>
      <ExampleTag className='ml-auto' />
    </div>
  )
}

export function DiscoverVisual () {
  const chips = ['Sé hacer velas', '10 horas a la semana', '$100.000 para partir', 'Me gusta lo artesanal', 'Vivo en Ñuñoa']
  return (
    <div>
      <VisualHeader title='Lo que me contaste' />
      <motion.div variants={stagger} initial='hidden' animate='show' className='flex flex-wrap gap-2'>
        {chips.map(chip => (
          <motion.span key={chip} variants={pop} className='bg-muted rounded-full border px-3 py-1.5 text-sm'>{chip}</motion.span>
        ))}
      </motion.div>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.75, duration: 0.6, ease: EASE }}
        className='mt-8 rounded-2xl border p-5'
      >
        <div className='flex items-start justify-between gap-3'>
          <p className='font-medium'>Velas aromáticas de soya para regalo</p>
          <span className='shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800'>Supuesto por validar</span>
        </div>
        <dl className='text-muted-foreground mt-4 grid gap-2 text-sm'>
          <div className='flex gap-2'><dt className='text-foreground w-24 shrink-0'>A quién</dt><dd>Personas que buscan regalos personalizados</dd></div>
          <div className='flex gap-2'><dt className='text-foreground w-24 shrink-0'>Cómo validar</dt><dd>Preventa a 10 conocidos antes de comprar más insumos</dd></div>
        </dl>
      </motion.div>
    </div>
  )
}

export function PriceVisual () {
  const parts = [
    { label: 'Materiales', value: 1180, color: 'bg-brand' },
    { label: 'Mano de obra', value: 750, color: 'bg-[oklch(0.62_0.18_300)]' },
    { label: 'Embalaje', value: 210, color: 'bg-brand-2' },
    { label: 'Gastos fijos', value: 160, color: 'bg-[oklch(0.78_0.12_80)]' }
  ]
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  return (
    <div>
      <VisualHeader title='Vela de soya 180 g' />
      <p className='text-muted-foreground text-sm'>Te cuesta hacerla</p>
      <p className='text-4xl font-semibold tracking-tight'>{formatCLP(total)}</p>
      <div className='mt-5 flex h-3 overflow-hidden rounded-full'>
        {parts.map((part, index) => (
          <motion.div
            key={part.label}
            className={part.color}
            initial={{ width: 0 }}
            animate={{ width: `${(part.value / total) * 100}%` }}
            transition={{ delay: 0.2 + index * 0.12, duration: 0.6, ease: EASE }}
          />
        ))}
      </div>
      <motion.ul variants={stagger} initial='hidden' animate='show' className='mt-5 grid grid-cols-2 gap-x-6 gap-y-2 text-sm'>
        {parts.map(part => (
          <motion.li key={part.label} variants={pop} className='flex items-center gap-2'>
            <span className={`size-2.5 rounded-full ${part.color}`} />
            <span className='text-muted-foreground'>{part.label}</span>
            <span className='ml-auto font-medium'>{formatCLP(part.value)}</span>
          </motion.li>
        ))}
      </motion.ul>
      <motion.div variants={stagger} initial='hidden' animate='show' className='mt-6 grid grid-cols-3 gap-2 text-center'>
        {[
          { label: 'Mínimo', value: 2300, note: 'no pierdes' },
          { label: 'Sugerido', value: 3990, note: 'margen 42%', strong: true },
          { label: 'Premium', value: 4990, note: 'margen 54%' }
        ].map(price => (
          <motion.div key={price.label} variants={pop} className={price.strong === true ? 'bg-accent rounded-xl p-3' : 'bg-muted/60 rounded-xl p-3'}>
            <p className='text-muted-foreground text-xs'>{price.label}</p>
            <p className='font-semibold'>{formatCLP(price.value)}</p>
            <p className='text-muted-foreground text-[11px]'>{price.note}</p>
          </motion.div>
        ))}
      </motion.div>
    </div>
  )
}

export function MarketVisual () {
  const min = 3000
  const max = 8500
  const pos = (value: number) => `${((value - min) / (max - min)) * 100}%`
  const refs = [3000, 3490, 3990, 4500, 4990, 5490, 6990, 8500]
  return (
    <div>
      <VisualHeader title='Velas de soya 150–200 g · Santiago' />
      <div className='grid grid-cols-4 gap-2 text-center'>
        {[
          { label: 'Mínimo', value: 3000 },
          { label: 'Mediana', value: 4745 },
          { label: 'Promedio', value: 5119 },
          { label: 'Máximo', value: 8500 }
        ].map((stat, index) => (
          <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + index * 0.08 }} className='bg-muted/60 rounded-xl p-2.5'>
            <p className='text-muted-foreground text-[11px]'>{stat.label}</p>
            <p className='text-sm font-semibold'>{formatCLP(stat.value)}</p>
          </motion.div>
        ))}
      </div>
      <div className='relative mt-10 mb-12 h-2 rounded-full bg-gradient-to-r from-emerald-200 via-amber-200 to-rose-200'>
        {refs.map((value, index) => (
          <motion.span
            key={value}
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3 + index * 0.06, type: 'spring', stiffness: 400, damping: 20 }}
            style={{ left: pos(value) }}
            className='border-card absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-slate-500'
          />
        ))}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.9, duration: 0.5, ease: EASE }}
          style={{ left: pos(3990) }}
          className='absolute top-5 -translate-x-1/2 text-center'
        >
          <span className='bg-primary mx-auto block h-3 w-px' />
          <span className='bg-primary text-primary-foreground rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap'>Tu precio $3.990</span>
        </motion.div>
      </div>
      <p className='text-muted-foreground text-xs leading-relaxed'>
        8 referencias comparables · precios <strong className='text-foreground'>publicados</strong> (no necesariamente vendidos) · fuentes y fecha de consulta en cada referencia.
      </p>
    </div>
  )
}

export function ContentVisual () {
  return (
    <div>
      <VisualHeader title='Contenido para tu vela de soya' />
      <div className='grid gap-4 sm:grid-cols-[1fr_0.9fr]'>
        <motion.div initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, ease: EASE }} className='overflow-hidden rounded-2xl border'>
          <div className='flex aspect-[4/3] items-center justify-center bg-gradient-to-br from-amber-100 via-orange-100 to-rose-100'>
            <motion.div animate={{ scale: [1, 1.06, 1] }} transition={{ duration: 3, repeat: Infinity }} className='text-5xl'>🕯️</motion.div>
          </div>
          <div className='p-3 text-sm'>
            <div className='flex gap-3 text-slate-600'><Heart className='size-4' /><MessageCircle className='size-4' /><Send className='size-4' /></div>
            <p className='mt-2 leading-snug'>Hecha a mano en Ñuñoa con cera de soya 🌿 El regalo perfecto para quien quieres. Pide la tuya por DM ✨</p>
          </div>
        </motion.div>
        <div className='flex flex-col justify-end gap-2 rounded-2xl bg-[#e7ddd3] p-3'>
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className='max-w-[90%] rounded-lg rounded-tl-none bg-white px-3 py-2 text-sm shadow-sm'>
            Hola, ¿tienen velas para regalo?
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }} className='ml-auto max-w-[90%] rounded-lg rounded-tr-none bg-[#d9fdd3] px-3 py-2 text-sm shadow-sm'>
            ¡Hola! Sí 😊 Tenemos velas de soya de 180 g a $3.990. Si llevas 3, el pack queda en $10.990. ¿Te muestro los aromas?
          </motion.div>
        </div>
      </div>
    </div>
  )
}
