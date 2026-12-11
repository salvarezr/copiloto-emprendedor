import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { CircleAlert, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/form/FormField'
import { applyFieldErrors } from '@/features/auth/applyFieldErrors'
import { GOOGLE_ERRORS, GoogleButton, OrDivider } from '@/features/auth/GoogleButton'
import { type LoginValues, loginSchema } from '@/features/auth/schemas'
import { meQueryKey } from '@/features/auth/useAuth'
import { authApi } from '@/services/auth'
import { safeNext } from '@/lib/utils'
import { AuthShell } from './AuthShell'

export function LoginPage () {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const errorCode = params.get('error')
  const googleError = errorCode !== null ? (GOOGLE_ERRORS[errorCode] ?? GOOGLE_ERRORS.google_error) : undefined
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' }
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      const user = await authApi.login(values)
      queryClient.setQueryData(meQueryKey, user)
      navigate(safeNext(params.get('next')), { replace: true })
    } catch (error) {
      applyFieldErrors(error, setError, ['email', 'password'])
    }
  })

  return (
    <AuthShell
      title='Hola de nuevo'
      subtitle='Ingresa para seguir con tu negocio.'
      footer={<>¿Primera vez? <Link to='/registro' className='text-foreground font-medium underline-offset-4 hover:underline'>Crea tu cuenta gratis</Link></>}
    >
      {googleError !== undefined && (
        <div role='alert' className='border-destructive/30 bg-destructive/5 text-destructive mb-6 flex gap-2 rounded-lg border p-3 text-sm'>
          <CircleAlert className='mt-0.5 size-4 shrink-0' />
          {googleError}
        </div>
      )}
      <GoogleButton next={params.get('next')} />
      <OrDivider />
      <form onSubmit={onSubmit} className='grid gap-5' noValidate>
        <FormField label='Correo' type='email' autoComplete='email' autoFocus registration={register('email')} error={errors.email?.message} />
        <div className='grid gap-2'>
          <FormField label='Contraseña' type='password' autoComplete='current-password' registration={register('password')} error={errors.password?.message} />
          <Link to='/recuperar' className='text-muted-foreground hover:text-foreground justify-self-end text-xs'>¿Olvidaste tu contraseña?</Link>
        </div>
        <Button type='submit' size='lg' disabled={isSubmitting}>
          {isSubmitting && <Loader2 className='animate-spin' />}
          Ingresar
        </Button>
      </form>
    </AuthShell>
  )
}
