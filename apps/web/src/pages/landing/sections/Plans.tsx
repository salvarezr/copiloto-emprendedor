import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { motion } from 'motion/react'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { billingApi } from '@/services/billing'
import { cn, formatCLP } from '@/lib/utils'
import { EASE, SectionHeading } from '../motion'

export function Plans () {
  const { data: plans, isPending, isError, refetch } = useQuery({ queryKey: ['plans'], queryFn: billingApi.plans, staleTime: 5 * 60_000 })

  return (
    <section id='planes' className='scroll-mt-16 py-28 sm:py-36'>
      <div className='mx-auto max-w-6xl px-4'>
        <SectionHeading eyebrow='Planes' title='Parte gratis. Sube cuando lo necesites.' description='Precios mensuales en pesos chilenos, IVA incluido. Cancela cuando quieras.' />

        <div className='mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-4'>
          {isPending && Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className='h-[420px] rounded-2xl' />)}

          {isError && (
            <div className='text-muted-foreground col-span-full rounded-2xl border border-dashed p-10 text-center text-sm'>
              No pudimos cargar los planes.{' '}
              <button className='text-foreground underline underline-offset-4' onClick={() => { void refetch() }}>Reintentar</button>
            </div>
          )}

          {plans?.map((plan, index) => (
            <motion.article
              key={plan.code}
              initial={{ opacity: 0, y: 50 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.7, ease: EASE, delay: index * 0.1 }}
              className={cn(
                'bg-card relative flex flex-col rounded-2xl border p-6',
                plan.highlighted && 'border-primary/40 shadow-primary/10 shadow-xl ring-primary/20 ring-4'
              )}
            >
              {plan.highlighted && (
                <span className='bg-gradient-brand absolute -top-3 left-6 rounded-full px-3 py-0.5 text-xs font-medium text-white'>Recomendado</span>
              )}
              <h3 className='font-semibold'>{plan.name}</h3>
              <p className='text-muted-foreground mt-1 min-h-10 text-sm'>{plan.description}</p>
              <p className='mt-6'>
                <span className='text-4xl font-semibold tracking-tight'>{plan.priceClp === 0 ? 'Gratis' : formatCLP(plan.priceClp)}</span>
                {plan.priceClp > 0 && <span className='text-muted-foreground text-sm'> /mes</span>}
              </p>
              <ul className='mt-6 grid flex-1 content-start gap-2.5 text-sm'>
                {plan.bullets.map(bullet => (
                  <li key={bullet} className='flex gap-2'><Check className='text-success mt-0.5 size-4 shrink-0' /> {bullet}</li>
                ))}
              </ul>
              <Button asChild className='mt-8' variant={plan.highlighted ? 'brand' : 'outline'}>
                <Link to={`/registro?plan=${plan.code}`}>{plan.priceClp === 0 ? 'Comenzar gratis' : `Elegir ${plan.name}`}</Link>
              </Button>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  )
}
