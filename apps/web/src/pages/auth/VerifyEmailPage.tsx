import { useEffect, useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { motion } from 'motion/react'
import { CircleAlert, CircleCheck, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { meQueryKey } from '@/features/auth/useAuth'
import { authApi } from '@/services/auth'
import { AuthShell } from './AuthShell'

export function VerifyEmailPage () {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const queryClient = useQueryClient()
  const verify = useMutation({
    mutationFn: authApi.verifyEmail,
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: meQueryKey }) }
  })
  // StrictMode ejecuta los efectos dos veces en desarrollo: el enlace es de un solo uso.
  const started = useRef(false)

  useEffect(() => {
    if (token !== '' && !started.current) {
      started.current = true
      verify.mutate(token)
    }
  }, [token, verify])

  const failed = token === '' || verify.isError
  const title = verify.isSuccess ? '¡Correo confirmado!' : failed ? 'No pudimos confirmar tu correo' : 'Confirmando tu correo…'
  const subtitle = verify.isSuccess
    ? 'Tu cuenta quedó lista.'
    : failed ? (verify.error?.message ?? 'El enlace está incompleto. Ábrelo directamente desde el correo.') : 'Un segundo.'

  return (
    <AuthShell title={title} subtitle={subtitle}>
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className='mb-8'>
        {verify.isSuccess
          ? <CircleCheck className='text-success size-12' />
          : failed ? <CircleAlert className='text-destructive size-12' /> : <Loader2 className='text-primary size-12 animate-spin' />}
      </motion.div>
      <Button asChild size='lg' className='w-full'>
        <Link to='/app'>{failed ? 'Ir a mi cuenta y pedir otro enlace' : 'Ir a mi cuenta'}</Link>
      </Button>
    </AuthShell>
  )
}
