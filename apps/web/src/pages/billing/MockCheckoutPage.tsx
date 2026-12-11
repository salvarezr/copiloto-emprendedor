import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { motion } from 'motion/react'
import { FlaskConical, Loader2, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Logo } from '@/components/brand/Logo'
import { billingApi, billingKeys } from '@/services/billing'
import { copilotKeys } from '@/services/copilot'
import type { ApiError } from '@/services/http'
import { formatCLP } from '@/lib/utils'

/**
 * Pasarela de pago SIMULADA (solo desarrollo local). No pide datos de tarjeta ni cobra:
 * solo permite probar el flujo aprobando o rechazando. Con Flow, aquí se redirige a su checkout.
 */
export function MockCheckoutPage () {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: info, isPending, error } = useQuery<Awaited<ReturnType<typeof billingApi.checkout>>, ApiError>({
    queryKey: ['checkout', token], queryFn: () => billingApi.checkout(token), enabled: token !== '', retry: false
  })
  const complete = useMutation<{ status: string }, ApiError, boolean>({
    mutationFn: approved => billingApi.completeMock(token, approved),
    onSuccess: (res) => {
      for (const key of [billingKeys.overview, copilotKeys.usage]) void queryClient.invalidateQueries({ queryKey: key })
      navigate(`/app/suscripcion?pago=${res.status}`, { replace: true })
    }
  })

  return (
    <div className='bg-muted/40 flex min-h-svh flex-col items-center justify-center gap-6 p-4'>
      <Logo to='/app' />
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className='bg-card w-full max-w-md rounded-2xl border p-6 shadow-xl'>
        <p className='flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900'>
          <FlaskConical className='size-4 shrink-0' /> Pasarela de pago simulada (modo local). No se pide tarjeta ni se realizan cobros.
        </p>
        {isPending && token !== '' && <Skeleton className='mt-5 h-24' />}
        {(error !== null || token === '') && (
          <div className='mt-5 text-sm'>
            <p>{error?.message ?? 'Falta el código del pago.'}</p>
            <Button asChild className='mt-4' variant='outline'><Link to='/app/suscripcion'>Volver</Link></Button>
          </div>
        )}
        {info !== undefined && (
          <>
            <div className='mt-5'>
              <p className='text-muted-foreground text-sm'>Vas a pagar</p>
              <p className='mt-1 text-3xl font-semibold tracking-tight'>{formatCLP(info.amountClp)}</p>
              <p className='text-muted-foreground mt-1 text-sm'>Plan {info.planName} · mensual · IVA incluido</p>
            </div>
            {info.status !== 'pendiente'
              ? <p className='mt-5 text-sm'>Este pago ya fue procesado ({info.status}). <Link to='/app/suscripcion' className='text-primary font-medium'>Ver mi suscripción</Link></p>
              : (
                <div className='mt-6 grid gap-2'>
                  <Button size='lg' onClick={() => complete.mutate(true)} disabled={complete.isPending}>
                    {complete.isPending && complete.variables && <Loader2 className='animate-spin' />}<ShieldCheck /> Simular pago aprobado
                  </Button>
                  <Button size='lg' variant='outline' onClick={() => complete.mutate(false)} disabled={complete.isPending}>Simular pago rechazado</Button>
                  <Button variant='ghost' asChild><Link to='/app/suscripcion'>Cancelar</Link></Button>
                  {complete.error !== null && <p className='text-destructive text-sm'>{complete.error.message}</p>}
                </div>
                )}
          </>
        )}
      </motion.div>
    </div>
  )
}
