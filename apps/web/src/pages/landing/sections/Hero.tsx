import { type ReactNode, useRef } from 'react'
import { Link } from 'react-router'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { ArrowDown, ArrowRight, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EASE, ExampleTag } from '../motion'

const headline = ['No', 'necesitas', 'saber', 'de', 'negocios', 'para']

export function Hero () {
  const ref = useRef<HTMLElement>(null)
  const reduce = useReducedMotion() === true
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })

  // Parallax: el texto sube, la tarjeta se inclina y se aleja, los fondos se separan.
  const textY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -90])
  const textOpacity = useTransform(scrollYProgress, [0, 0.6], [1, 0])
  const cardY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 140])
  const cardRotate = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 18])
  const cardScale = useTransform(scrollYProgress, [0, 1], [1, reduce ? 1 : 0.86])
  const blobA = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -220])
  const blobB = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 260])

  return (
    <section ref={ref} className='relative flex min-h-svh items-center overflow-hidden pt-28 pb-20'>
      <div aria-hidden='true' className='bg-grid absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]' />
      <motion.div aria-hidden='true' style={{ y: blobA }} className='bg-brand/25 absolute -top-32 -left-32 size-[34rem] rounded-full blur-3xl' />
      <motion.div aria-hidden='true' style={{ y: blobB }} className='bg-brand-2/25 absolute top-40 -right-40 size-[30rem] rounded-full blur-3xl' />

      <div className='relative mx-auto grid w-full max-w-6xl items-center gap-14 px-4 lg:grid-cols-[1.15fr_1fr]'>
        <motion.div style={{ y: textY, opacity: textOpacity }}>
          <motion.span
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE }}
            className='bg-card/70 text-muted-foreground inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs backdrop-blur'
          >
            <Sparkles className='text-primary size-3.5' /> Tu copiloto para emprender en Chile
          </motion.span>

          <h1 className='mt-6 text-5xl leading-[1.02] font-semibold tracking-tight text-balance sm:text-6xl lg:text-7xl'>
            {headline.map((word, index) => (
              <span key={word + index} className='inline-block overflow-hidden pb-1 align-bottom'>
                <motion.span
                  className='inline-block'
                  initial={{ y: '110%' }}
                  animate={{ y: '0%' }}
                  transition={{ duration: 0.8, ease: EASE, delay: 0.1 + index * 0.06 }}
                >
                  {word}&nbsp;
                </motion.span>
              </span>
            ))}
            <span className='inline-block overflow-hidden pb-2 align-bottom'>
              <motion.span
                className='font-display text-gradient inline-block pr-2 font-normal italic'
                initial={{ y: '110%' }}
                animate={{ y: '0%' }}
                transition={{ duration: 0.9, ease: EASE, delay: 0.1 + headline.length * 0.06 }}
              >
                emprender.
              </motion.span>
            </span>
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE, delay: 0.6 }}
            className='text-muted-foreground mt-6 max-w-xl text-lg text-pretty sm:text-xl'
          >
            Tu copiloto te ayuda a descubrir qué vender, cuánto cobrar, cómo diferenciarte y cómo conseguir tus primeros clientes.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE, delay: 0.75 }}
            className='mt-9 flex flex-wrap items-center gap-3'
          >
            <Button asChild size='xl' variant='brand'>
              <Link to='/registro'>Comenzar gratis <ArrowRight /></Link>
            </Button>
            <Button asChild size='xl' variant='ghost'>
              <a href='#como-funciona'>Ver cómo funciona <ArrowDown /></a>
            </Button>
          </motion.div>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }} className='text-muted-foreground mt-4 text-sm'>
            Sin tarjeta de crédito.
          </motion.p>
        </motion.div>

        <div className='[perspective:1200px]'>
          <motion.div
            style={{ y: cardY, rotateX: cardRotate, scale: cardScale }}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, ease: EASE, delay: 0.35 }}
            className='bg-card/90 relative rounded-2xl border p-5 shadow-2xl shadow-black/[0.08] backdrop-blur'
          >
            <HeroConversation />
          </motion.div>
        </div>
      </div>
    </section>
  )
}

function Bubble ({ from, delay, children }: { from: 'user' | 'copilot', delay: number, children: ReactNode }) {
  const isUser = from === 'user'
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: EASE, delay }}
      className={isUser
        ? 'bg-primary text-primary-foreground ml-auto max-w-[80%] rounded-2xl rounded-br-sm px-4 py-2.5 text-sm'
        : 'bg-muted max-w-[85%] rounded-2xl rounded-bl-sm px-4 py-2.5 text-sm'}
    >
      {children}
    </motion.div>
  )
}

function HeroConversation () {
  return (
    <div className='grid gap-3'>
      <div className='flex items-center gap-2 border-b pb-3'>
        <span className='bg-gradient-brand flex size-7 items-center justify-center rounded-lg text-white'><Sparkles className='size-3.5' /></span>
        <p className='text-sm font-medium'>Copiloto</p>
        <ExampleTag className='ml-auto' />
      </div>
      <Bubble from='user' delay={1.0}>Hago velas de soya. ¿A cuánto debería venderlas?</Bubble>
      <Bubble from='copilot' delay={1.6}>Calculemos tu costo real. ¿Cuánta cera usas por vela y cuánto te demoras en hacer un lote?</Bubble>
      <Bubble from='user' delay={2.2}>180 g por vela, y un lote de 12 me toma 2 horas.</Bubble>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE, delay: 2.9 }}
        className='rounded-xl border p-4'
      >
        <p className='text-muted-foreground text-xs'>Vela de soya 180 g</p>
        <div className='mt-3 grid grid-cols-3 gap-2 text-center'>
          {[
            { label: 'Te cuesta', value: '$2.300' },
            { label: 'Precio mínimo', value: '$2.300' },
            { label: 'Precio sugerido', value: '$3.990', highlight: true }
          ].map(item => (
            <div key={item.label} className={item.highlight === true ? 'bg-accent rounded-lg p-2' : 'p-2'}>
              <p className='text-muted-foreground text-[11px]'>{item.label}</p>
              <p className={item.highlight === true ? 'text-accent-foreground font-semibold' : 'font-semibold'}>{item.value}</p>
            </div>
          ))}
        </div>
        <p className='text-muted-foreground mt-3 text-xs'>Con el precio sugerido ganas <span className='text-foreground font-medium'>$1.690 por vela</span>, incluyendo tu tiempo.</p>
      </motion.div>
    </div>
  )
}
