import { useRef, useState } from 'react'
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useTransform } from 'motion/react'
import { Calculator, Lightbulb, Megaphone, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EASE } from '../motion'
import { ContentVisual, DiscoverVisual, MarketVisual, PriceVisual } from './storyVisuals'

const steps = [
  {
    icon: Lightbulb,
    title: 'Cuéntale qué sabes hacer',
    text: 'Tus habilidades, tu tiempo y tu presupuesto. El copiloto te propone ideas realistas y te dice qué es supuesto y qué está comprobado.',
    Visual: DiscoverVisual
  },
  {
    icon: Calculator,
    title: 'Calcula tu precio real',
    text: 'Materiales, mano de obra, embalaje, comisiones y gastos fijos. Te muestra cuánto te cuesta cada producto y a cuánto venderlo para ganar.',
    Visual: PriceVisual
  },
  {
    icon: Search,
    title: 'Mira el mercado con honestidad',
    text: 'Compara solo con productos equivalentes, con fuentes y fecha. Y te recuerda que un precio publicado no es lo mismo que uno vendido.',
    Visual: MarketVisual
  },
  {
    icon: Megaphone,
    title: 'Vende con contenido listo',
    text: 'Publicaciones, mensajes de WhatsApp, descripciones y promociones escritas para tu negocio y tu público.',
    Visual: ContentVisual
  }
]

/**
 * Scroll storytelling: la sección mide N pantallas y su contenido queda fijo (sticky)
 * mientras el avance del scroll decide qué paso se muestra.
 */
export function StoryScroll () {
  const ref = useRef<HTMLElement>(null)
  const [active, setActive] = useState(0)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  const rail = useTransform(scrollYProgress, [0, 1], ['0%', '100%'])

  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    setActive(Math.min(steps.length - 1, Math.max(0, Math.floor(value * steps.length))))
  })

  const { Visual } = steps[active]

  return (
    <section ref={ref} id='como-funciona' className='relative' style={{ height: `${steps.length * 100}svh` }}>
      <div className='sticky top-0 flex h-svh items-center overflow-hidden'>
        <div aria-hidden='true' className='from-accent/40 absolute inset-0 bg-gradient-to-b to-transparent' />
        <div className='relative mx-auto grid w-full max-w-6xl items-center gap-8 px-4 pt-16 lg:grid-cols-[1fr_1.1fr] lg:gap-16'>
          <div>
            <p className='text-primary text-sm font-medium'>Cómo funciona</p>
            <h2 className='mt-3 text-3xl font-semibold tracking-tight sm:text-5xl'>De la idea a tus primeras ventas</h2>

            {/* Escritorio: lista con riel de progreso */}
            <div className='relative mt-10 hidden pl-6 lg:block'>
              <div className='bg-border absolute top-0 bottom-0 left-0 w-px' />
              <motion.div style={{ height: rail }} className='bg-gradient-brand absolute top-0 left-0 w-px' />
              <ol className='grid gap-7'>
                {steps.map((step, index) => (
                  <li key={step.title} className={cn('transition-opacity duration-500', index === active ? 'opacity-100' : 'opacity-35')}>
                    <div className='flex items-center gap-3'>
                      <step.icon className={cn('size-4', index === active ? 'text-primary' : 'text-muted-foreground')} />
                      <h3 className='font-medium'>{step.title}</h3>
                    </div>
                    <AnimatePresence initial={false}>
                      {index === active && (
                        <motion.p
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.4, ease: EASE }}
                          className='text-muted-foreground mt-2 overflow-hidden text-sm leading-relaxed'
                        >
                          {step.text}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </li>
                ))}
              </ol>
            </div>

            {/* Móvil: solo el paso activo */}
            <div className='mt-6 lg:hidden'>
              <div className='flex gap-1.5'>
                {steps.map((step, index) => (
                  <span key={step.title} className={cn('h-1 flex-1 rounded-full transition-colors duration-500', index <= active ? 'bg-primary' : 'bg-border')} />
                ))}
              </div>
              <AnimatePresence mode='wait'>
                <motion.div key={active} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }} className='mt-5'>
                  <h3 className='font-medium'>{steps[active].title}</h3>
                  <p className='text-muted-foreground mt-1 text-sm'>{steps[active].text}</p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <div className='relative'>
            <div className='bg-card relative min-h-[340px] overflow-hidden rounded-3xl border p-6 shadow-2xl shadow-black/[0.07] sm:min-h-[420px] sm:p-8'>
              <AnimatePresence mode='wait'>
                <motion.div
                  key={active}
                  initial={{ opacity: 0, y: 30, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -30, filter: 'blur(6px)' }}
                  transition={{ duration: 0.5, ease: EASE }}
                >
                  <Visual />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
