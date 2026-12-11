import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/form/FormField'
import { applyFieldErrors } from '@/features/auth/applyFieldErrors'
import { type ResetValues, resetSchema } from '@/features/auth/schemas'
import { authApi } from '@/services/auth'
import { AuthShell } from './AuthShell'

export function ResetPasswordPage () {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '', confirm: '' }
  })

  const onSubmit = handleSubmit(async ({ password }) => {
    try {
      const { message } = await authApi.reset(token, password)
      queryClient.clear()
      toast.success(message)
      navigate('/ingresar', { replace: true })
    } catch (error) {
      applyFieldErrors(error, setError, ['password'])
    }
  })

  if (token === '') {
    return (
      <AuthShell title='Enlace incompleto' subtitle='Abre el enlace directamente desde el correo que te enviamos.'>
        <Button asChild size='lg' className='w-full'><Link to='/recuperar'>Pedir un enlace nuevo</Link></Button>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title='Crea una contraseña nueva'
      subtitle='Por seguridad, cerraremos tus sesiones abiertas en otros dispositivos.'
      footer={<Link to='/recuperar' className='hover:text-foreground'>¿El enlace expiró? Pide uno nuevo</Link>}
    >
      <form onSubmit={onSubmit} className='grid gap-5' noValidate>
        <FormField label='Contraseña nueva' type='password' autoComplete='new-password' autoFocus registration={register('password')} error={errors.password?.message} hint='Mínimo 8 caracteres, con letras y números.' />
        <FormField label='Repite la contraseña' type='password' autoComplete='new-password' registration={register('confirm')} error={errors.confirm?.message} />
        <Button type='submit' size='lg' disabled={isSubmitting}>
          {isSubmitting && <Loader2 className='animate-spin' />}
          Guardar contraseña
        </Button>
      </form>
    </AuthShell>
  )
}
