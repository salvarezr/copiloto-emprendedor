import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/form/FormField'
import { applyFieldErrors } from '@/features/auth/applyFieldErrors'
import { GoogleButton, OrDivider } from '@/features/auth/GoogleButton'
import { type RegisterValues, registerSchema } from '@/features/auth/schemas'
import { meQueryKey } from '@/features/auth/useAuth'
import { authApi } from '@/services/auth'
import { AuthShell } from './AuthShell'

export function RegisterPage () {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const camino = params.get('camino')
  const onboardingPath = camino === 'A' || camino === 'B' ? `/bienvenida?camino=${camino}` : '/bienvenida'
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' }
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      const user = await authApi.register(values)
      queryClient.setQueryData(meQueryKey, user)
      toast.success('¡Bienvenida/o! Te enviamos un correo para confirmar tu cuenta.')
      navigate(onboardingPath, { replace: true })
    } catch (error) {
      applyFieldErrors(error, setError, ['name', 'email', 'password'])
    }
  })

  return (
    <AuthShell
      title='Crea tu cuenta gratis'
      subtitle='Sin tarjeta de crédito. En unos minutos tendrás tu primer producto con precio calculado.'
      footer={<>¿Ya tienes cuenta? <Link to='/ingresar' className='text-foreground font-medium underline-offset-4 hover:underline'>Ingresa</Link></>}
    >
      <GoogleButton label='Registrarme con Google' next={onboardingPath} />
      <OrDivider />
      <form onSubmit={onSubmit} className='grid gap-5' noValidate>
        <FormField label='¿Cómo te llamas?' autoComplete='name' autoFocus registration={register('name')} error={errors.name?.message} />
        <FormField label='Correo' type='email' autoComplete='email' registration={register('email')} error={errors.email?.message} />
        <FormField
          label='Contraseña'
          type='password'
          autoComplete='new-password'
          registration={register('password')}
          error={errors.password?.message}
          hint='Mínimo 8 caracteres, con letras y números.'
        />
        <Button type='submit' size='lg' variant='brand' disabled={isSubmitting}>
          {isSubmitting && <Loader2 className='animate-spin' />}
          Crear cuenta
        </Button>
        <p className='text-muted-foreground text-center text-xs'>
          Al crear tu cuenta aceptas los términos de uso y la política de privacidad.
        </p>
      </form>
    </AuthShell>
  )
}
