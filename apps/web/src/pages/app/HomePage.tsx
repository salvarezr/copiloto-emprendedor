import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router'
import { motion } from 'motion/react'
import { ArrowRight, Check, Circle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCurrentUser } from '@/features/auth/useAuth'
import { useBusiness } from '@/services/business'
import { cn, firstName } from '@/lib/utils'
import { HomeInsights, useHomeSummary } from './HomeInsights'

const container = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } }
const item = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0 } }

export function HomePage () {
  const user = useCurrentUser()
  const [params, setParams] = useSearchParams()
  const { data: business, isPending } = useBusiness()
  const summary = useHomeSummary(business !== null && business !== undefined)

  useEffect(() => {
    if (params.get('listo') === '1') {
      toast.success('¡Listo! Ya conocemos tu emprendimiento.')
      params.delete('listo')
      setParams(params, { replace: true })
    }
  }, [params, setParams])

  if (isPending) return <Skeleton className='h-80 rounded-2xl' />

  const hasBusiness = business !== null && business !== undefined
  const productCount = summary.data?.productCount ?? 0
  const pricedCount = summary.data?.pricedCount ?? 0

  const steps = [
    { label: 'Crear tu cuenta', done: true },
    { label: 'Confirmar tu correo', done: user.emailVerified },
    { label: 'Contarnos de tu emprendimiento', done: hasBusiness, to: '/bienvenida' },
    { label: 'Agregar tu primer producto', done: productCount > 0, to: '/app/productos' },
    { label: 'Calcular su precio', done: pricedCount > 0, to: '/app/costos' }
  ]
  const completed = steps.filter(step => step.done).length

  const nextStep = !hasBusiness
    ? { eyebrow: 'Tu próximo paso', title: 'Cuéntanos de tu emprendimiento', text: 'Con unas pocas preguntas el copiloto entiende en qué estás y te propone por dónde partir.', to: '/bienvenida', cta: 'Comenzar' }
    : business.stage === 'idea' && productCount === 0
      ? { eyebrow: 'Tu próximo paso', title: 'Descubre qué podrías vender', text: 'Con lo que sabes hacer, el copiloto te propone ideas realistas y cómo validarlas sin arriesgar plata.', to: '/app/negocio?tab=ideas', cta: 'Ver ideas' }
      : productCount === 0
        ? { eyebrow: 'Tu próximo paso', title: 'Agrega tu primer producto', text: 'Registra sus materiales y el tiempo que te toma. Con eso calculamos cuánto te cuesta de verdad.', to: '/app/productos?nuevo=1', cta: 'Agregar producto' }
        : pricedCount === 0
          ? { eyebrow: 'Tu próximo paso', title: 'Calcula tu precio real', text: 'Mira cuánto te cuesta cada producto y a cuánto venderlo para ganar.', to: '/app/costos', cta: 'Ir a la calculadora' }
          : { eyebrow: 'Sigue creciendo', title: 'Prepara tu próxima publicación', text: 'El asistente comercial escribe tus posts, mensajes y promociones a partir de tus productos.', to: '/app/contenido', cta: 'Crear contenido' }

  return (
    <motion.div variants={container} initial='hidden' animate='show' className='grid gap-8'>
      <motion.div variants={item}>
        <p className='text-muted-foreground text-sm first-letter:uppercase'>{new Date().toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1 className='mt-1 text-3xl font-semibold tracking-tight'>Hola, {firstName(user.name)}</h1>
        {hasBusiness && <p className='text-muted-foreground mt-1'>{business.name}</p>}
      </motion.div>

      <motion.section variants={item} className='bg-gradient-brand relative overflow-hidden rounded-2xl p-6 text-white sm:p-8'>
        <div className='bg-grid absolute inset-0 opacity-20' />
        <div className='relative max-w-xl'>
          <p className='text-sm text-white/80'>{nextStep.eyebrow}</p>
          <h2 className='font-display mt-2 text-3xl leading-tight italic sm:text-4xl'>{nextStep.title}</h2>
          <p className='mt-3 text-white/85'>{nextStep.text}</p>
          <Button asChild variant='secondary' className='mt-6'>
            <Link to={nextStep.to}>{nextStep.cta} <ArrowRight /></Link>
          </Button>
        </div>
      </motion.section>

      {hasBusiness && <motion.div variants={item}><HomeInsights summary={summary.data} loading={summary.isPending} /></motion.div>}

      <motion.section variants={item} className='bg-card rounded-2xl border p-6'>
        <div className='flex items-center justify-between gap-4'>
          <h2 className='font-medium'>Primeros pasos</h2>
          <span className='text-muted-foreground text-sm'>{completed} de {steps.length}</span>
        </div>
        <div className='bg-muted mt-4 h-1.5 overflow-hidden rounded-full'>
          <motion.div
            className='bg-gradient-brand h-full rounded-full'
            initial={{ width: 0 }}
            animate={{ width: `${(completed / steps.length) * 100}%` }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
          />
        </div>
        <ul className='mt-5 grid gap-1'>
          {steps.map(step => {
            const content = (
              <>
                {step.done
                  ? <span className='bg-success flex size-5 items-center justify-center rounded-full text-white'><Check className='size-3' /></span>
                  : <Circle className='text-muted-foreground/50 size-5' />}
                <span className={cn(step.done && 'text-muted-foreground line-through')}>{step.label}</span>
                {!step.done && step.to !== undefined && <ArrowRight className='text-muted-foreground ml-auto size-4' />}
              </>
            )
            return (
              <li key={step.label}>
                {!step.done && step.to !== undefined
                  ? <Link to={step.to} className='hover:bg-muted flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm transition-colors'>{content}</Link>
                  : <div className='flex items-center gap-3 px-2 py-2.5 text-sm'>{content}</div>}
              </li>
            )
          })}
        </ul>
      </motion.section>
    </motion.div>
  )
}
