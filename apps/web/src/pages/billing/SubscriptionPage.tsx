import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { motion } from 'motion/react'
import { Check, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { type BillingOverview, billingApi, billingKeys } from '@/services/billing'
import { catalogApi, keys } from '@/services/catalog'
import { copilotApi, copilotKeys } from '@/services/copilot'
import type { ApiError } from '@/services/http'
import { cn, formatCLP } from '@/lib/utils'

const date = (iso: string | null) => (iso === null ? '' : new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' }))

function statusLine (o: BillingOverview): { text: string, tone: string } {
  const sub = o.subscription
  const plan = o.effectivePlan
  if (plan.status === 'trial') return { text: `Prueba gratis del plan ${plan.name} hasta el ${date(plan.periodEnd)}. Sin tarjeta: al terminar sigues en Gratis.`, tone: 'bg-accent text-accent-foreground' }
  if (plan.status === 'impaga') return { text: `No pudimos cobrar tu renovación. Mantienes tu plan por unos días: actualiza tu pago para no perder beneficios.`, tone: 'bg-amber-100 text-amber-900' }
  if (plan.status === 'activa' && sub?.cancelAtPeriodEnd === true) return { text: `Tu plan termina el ${date(plan.periodEnd)}. Después pasas a Gratis sin perder tus datos.`, tone: 'bg-amber-100 text-amber-900' }
  if (plan.status === 'activa' && sub?.pendingPlanCode !== null && sub?.pendingPlanCode !== undefined) return { text: `El ${date(plan.periodEnd)} cambiarás al plan ${sub.pendingPlanCode}.`, tone: 'bg-accent text-accent-foreground' }
  if (plan.status === 'activa') return { text: `Se renueva el ${date(plan.periodEnd)} por ${formatCLP(plan.priceClp)}.`, tone: 'bg-emerald-100 text-emerald-900' }
  return { text: 'Estás en el plan Gratis.', tone: 'bg-muted text-muted-foreground' }
}

function Meter ({ label, used, limit }: { label: string, used: number, limit: number }) {
  const pct = limit === 0 ? 100 : Math.min(100, (used / limit) * 100)
  return (
    <div>
      <div className='flex justify-between text-sm'><span className='text-muted-foreground'>{label}</span><span className='font-medium'>{used} / {limit}</span></div>
      <div className='bg-muted mt-1.5 h-2 overflow-hidden rounded-full'>
        <motion.div className={cn('h-full rounded-full', pct >= 90 ? 'bg-destructive' : pct >= 70 ? 'bg-amber-400' : 'bg-gradient-brand')} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.7 }} />
      </div>
    </div>
  )
}

export function SubscriptionPage () {
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const { data: overview, isPending } = useQuery({ queryKey: billingKeys.overview, queryFn: billingApi.overview })
  const { data: plans = [] } = useQuery({ queryKey: billingKeys.plans, queryFn: billingApi.plans })
  const { data: usage } = useQuery({ queryKey: copilotKeys.usage, queryFn: copilotApi.usage })
  const { data: products } = useQuery({ queryKey: keys.products, queryFn: catalogApi.products })

  useEffect(() => {
    const pago = params.get('pago')
    if (pago === 'aprobado') toast.success('¡Pago aprobado! Tu plan ya está activo.')
    if (pago === 'rechazado') toast.error('El pago fue rechazado. No se hizo ningún cambio.')
    if (pago !== null) { params.delete('pago'); setParams(params, { replace: true }) }
  }, [params, setParams])

  const refresh = () => { for (const key of [billingKeys.overview, copilotKeys.usage]) void queryClient.invalidateQueries({ queryKey: key }) }
  const change = useMutation<Awaited<ReturnType<typeof billingApi.change>>, ApiError, string>({
    mutationFn: code => billingApi.change(code),
    onSuccess: (res) => { if (res.checkoutUrl !== undefined) { window.location.href = res.checkoutUrl; return } toast.success(res.message); refresh() },
    onError: e => toast.error(e.message)
  })
  const cancel = useMutation<{ message: string }, ApiError>({ mutationFn: billingApi.cancel, onSuccess: r => { toast(r.message); refresh() }, onError: e => toast.error(e.message) })
  const resume = useMutation<{ message: string }, ApiError>({ mutationFn: billingApi.resume, onSuccess: r => { toast.success(r.message); refresh() }, onError: e => toast.error(e.message) })

  if (isPending || overview === undefined) return <Skeleton className='h-96 rounded-2xl' />
  const plan = overview.effectivePlan
  const line = statusLine(overview)
  const sub = overview.subscription
  const paying = sub !== null && (sub.status === 'activa' || sub.status === 'impaga')

  return (
    <div className='grid gap-8'>
      <div>
        <h1 className='text-3xl font-semibold tracking-tight'>Mi suscripción</h1>
        <p className='text-muted-foreground mt-1'>Tu plan, lo que has usado este mes y tus pagos. Precios con IVA incluido.</p>
      </div>

      <section className='bg-card grid gap-6 rounded-2xl border p-6 lg:grid-cols-[1fr_1.2fr]'>
        <div>
          <p className='text-muted-foreground text-sm'>Plan actual</p>
          <p className='mt-1 text-3xl font-semibold tracking-tight'>{plan.name}</p>
          <p className={cn('mt-3 rounded-lg px-3 py-2 text-sm', line.tone)}>{line.text}</p>
          <div className='mt-4 flex flex-wrap gap-2'>
            {paying && sub?.cancelAtPeriodEnd !== true && <Button variant='ghost' size='sm' onClick={() => { if (confirm('¿Cancelar tu suscripción? Mantienes el plan hasta el fin del período.')) cancel.mutate() }} disabled={cancel.isPending}>Cancelar suscripción</Button>}
            {paying && sub?.cancelAtPeriodEnd === true && <Button size='sm' onClick={() => resume.mutate()} disabled={resume.isPending}>Mantener mi plan</Button>}
            {plan.status === 'trial' && <Button variant='ghost' size='sm' onClick={() => cancel.mutate()} disabled={cancel.isPending}>Terminar prueba</Button>}
          </div>
        </div>
        <div className='grid content-start gap-4'>
          {usage !== undefined && <Meter label='Consultas al copiloto este mes' used={usage.credits.used} limit={usage.credits.limit} />}
          <Meter label='Productos' used={products?.length ?? 0} limit={plan.limits.max_products ?? 0} />
          {usage !== undefined && (usage.research.limit > 0
            ? <Meter label='Búsquedas de mercado este mes' used={usage.research.used} limit={usage.research.limit} />
            : <p className='text-muted-foreground text-xs'>Búsqueda automática de precios de mercado: desde el plan Crece.</p>)}
        </div>
      </section>

      <section>
        <h2 className='font-medium'>Planes</h2>
        <div className='mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
          {plans.map((p, i) => {
            const isCurrent = p.code === plan.code && plan.status !== 'trial'
            const isScheduled = sub?.pendingPlanCode === p.code
            return (
              <motion.div key={p.code} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                className={cn('bg-card flex flex-col rounded-2xl border p-5', isCurrent && 'border-primary ring-primary/15 ring-4', p.highlighted && !isCurrent && 'border-primary/30')}>
                <p className='font-semibold'>{p.name}</p>
                <p className='mt-2 text-2xl font-semibold tracking-tight'>{p.priceClp === 0 ? 'Gratis' : formatCLP(p.priceClp)}{p.priceClp > 0 && <span className='text-muted-foreground text-sm font-normal'> /mes</span>}</p>
                <ul className='mt-4 grid flex-1 content-start gap-2 text-sm'>
                  {p.bullets.map(b => <li key={b} className='flex gap-2'><Check className='text-success mt-0.5 size-4 shrink-0' />{b}</li>)}
                </ul>
                <Button className='mt-5' variant={isCurrent ? 'secondary' : p.highlighted ? 'brand' : 'outline'} disabled={isCurrent || isScheduled || change.isPending || (p.priceClp === 0 && !paying)}
                  onClick={() => change.mutate(p.code)}>
                  {change.isPending && change.variables === p.code && <Loader2 className='animate-spin' />}
                  {isCurrent ? 'Tu plan' : isScheduled ? 'Programado' : p.priceClp === 0 ? (paying ? 'Bajar a Gratis' : 'Plan base') : paying && p.priceClp < plan.priceClp ? 'Cambiar al fin del período' : `Elegir ${p.name}`}
                </Button>
              </motion.div>
            )
          })}
        </div>
      </section>

      {overview.payments.length > 0 && (
        <section className='bg-card rounded-2xl border'>
          <h2 className='border-b px-5 py-3 font-medium'>Historial de pagos</h2>
          <ul className='divide-y text-sm'>
            {overview.payments.map(p => (
              <li key={p.publicId} className='flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3'>
                <span className='text-muted-foreground w-32'>{date(p.paidAt ?? p.createdAt)}</span>
                <span className='flex-1'>{p.planName} · {p.kind === 'renovacion' ? 'Renovación' : p.kind === 'cambio' ? 'Cambio de plan' : 'Alta'}</span>
                <span className='font-medium'>{formatCLP(p.amountClp)}</span>
                <span className={cn('rounded-full px-2 py-0.5 text-xs', p.status === 'aprobado' ? 'bg-emerald-100 text-emerald-800' : 'bg-destructive/10 text-destructive')}>{p.status}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
