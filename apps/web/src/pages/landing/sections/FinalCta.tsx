import { useRef } from 'react'
import { Link } from 'react-router'
import { motion, useScroll, useTransform } from 'motion/react'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function FinalCta () {
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'center center'] })
  const scale = useTransform(scrollYProgress, [0, 1], [0.86, 1])
  const radius = useTransform(scrollYProgress, [0, 1], [64, 28])

  return (
    <section ref={ref} className='px-4 pb-28'>
      <motion.div
        style={{ scale, borderRadius: radius }}
        className='bg-gradient-brand relative mx-auto max-w-6xl overflow-hidden px-6 py-20 text-center text-white sm:py-28'
      >
        <div aria-hidden='true' className='bg-grid absolute inset-0 opacity-25' />
        <motion.div
          aria-hidden='true'
          className='absolute -bottom-32 left-1/2 size-[30rem] -translate-x-1/2 rounded-full bg-white/20 blur-3xl'
          animate={{ scale: [1, 1.15, 1] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        />
        <div className='relative'>
          <h2 className='font-display mx-auto max-w-3xl text-5xl leading-[1.05] italic sm:text-7xl'>Tu negocio merece números claros.</h2>
          <p className='mx-auto mt-6 max-w-xl text-lg text-white/85'>Crea tu cuenta y calcula el precio de tu primer producto hoy.</p>
          <Button asChild size='xl' variant='secondary' className='mt-10'>
            <Link to='/registro'>Comenzar gratis <ArrowRight /></Link>
          </Button>
        </div>
      </motion.div>
    </section>
  )
}
