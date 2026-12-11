import { Link } from 'react-router'
import { motion } from 'motion/react'
import { ArrowRight, Check, Rocket, Store } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EASE, SectionHeading } from '../motion'

const paths = [
  {
    key: 'A',
    icon: Rocket,
    title: 'Quiero comenzar',
    lead: 'Tienes habilidades o ideas, pero no sabes por dónde partir.',
    bullets: ['Descubre qué vender con lo que ya sabes hacer', 'Valida tu idea antes de invertir', 'Consigue tus primeros clientes'],
    from: -80
  },
  {
    key: 'B',
    icon: Store,
    title: 'Ya tengo un emprendimiento',
    lead: 'Ya vendes, pero quieres ordenar tus números y crecer.',
    bullets: ['Conoce tus costos reales', 'Ajusta tus precios para ganar lo que corresponde', 'Vende más con contenido listo para publicar'],
    from: 80
  }
]

export function TwoPaths () {
  return (
    <section id='caminos' className='relative scroll-mt-16 py-28 sm:py-36'>
      <div className='mx-auto max-w-6xl px-4'>
        <SectionHeading
          eyebrow='Para quién es'
          title='Dos caminos, un mismo copiloto'
          description='Se adapta a la etapa en que estás. Tú eliges por dónde partir.'
        />
        <div className='mt-16 grid gap-6 md:grid-cols-2'>
          {paths.map(path => (
            <motion.article
              key={path.key}
              initial={{ opacity: 0, x: path.from, rotate: path.from > 0 ? 2 : -2 }}
              whileInView={{ opacity: 1, x: 0, rotate: 0 }}
              viewport={{ once: true, amount: 0.35 }}
              transition={{ duration: 0.9, ease: EASE }}
              whileHover={{ y: -6 }}
              className='group bg-card relative overflow-hidden rounded-3xl border p-8 shadow-sm transition-shadow hover:shadow-xl hover:shadow-black/[0.06]'
            >
              <div aria-hidden='true' className='bg-gradient-brand absolute -top-24 -right-24 size-56 rounded-full opacity-10 blur-2xl transition-opacity group-hover:opacity-25' />
              <span className='bg-accent text-accent-foreground flex size-11 items-center justify-center rounded-xl'>
                <path.icon className='size-5' />
              </span>
              <h3 className='mt-6 text-2xl font-semibold tracking-tight'>{path.title}</h3>
              <p className='text-muted-foreground mt-2'>{path.lead}</p>
              <ul className='mt-6 grid gap-3'>
                {path.bullets.map((bullet, index) => (
                  <motion.li
                    key={bullet}
                    initial={{ opacity: 0, x: -10 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.35 + index * 0.1, duration: 0.5, ease: EASE }}
                    className='flex items-start gap-3 text-sm'
                  >
                    <Check className='text-success mt-0.5 size-4 shrink-0' /> {bullet}
                  </motion.li>
                ))}
              </ul>
              <Button asChild variant='outline' className='mt-8'>
                <Link to={`/registro?camino=${path.key}`}>Empezar por aquí <ArrowRight className='transition-transform group-hover:translate-x-0.5' /></Link>
              </Button>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  )
}
