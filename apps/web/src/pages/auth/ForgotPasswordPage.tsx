import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { Loader2, MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/form/FormField'
import { applyFieldErrors } from '@/features/auth/applyFieldErrors'
import { type ForgotValues, forgotSchema } from '@/features/auth/schemas'
import { authApi } from '@/services/auth'
import { AuthShell } from './AuthShell'

export function ForgotPasswordPage () {
  const [sentTo, setSentTo] = useState<string | null>(null)
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' }
  })

  const onSubmit = handleSubmit(async ({ email }) => {
    try {
      await authApi.forgot(email)
      setSentTo(email)
    } catch (error) {
      applyFieldErrors(error, setError, ['email'])
    }
  })

  return (
    <AuthShell
      title='Recupera tu contraseña'
      subtitle='Te enviaremos un enlace para crear una nueva.'
      footer={<Link to='/ingresar' className='hover:text-foreground'>Volver a ingresar</Link>}
    >
      <AnimatePresence mode='wait'>
        {sentTo === null
          ? (
            <motion.form key='form' exit={{ opacity: 0, y: -8 }} onSubmit={onSubmit} className='grid gap-5' noValidate>
              <FormField label='Correo' type='email' autoComplete='email' autoFocus registration={register('email')} error={errors.email?.message} />
              <Button type='submit' size='lg' disabled={isSubmitting}>
                {isSubmitting && <Loader2 className='animate-spin' />}
                Enviar enlace
              </Button>
            </motion.form>
            )
          : (
            <motion.div key='sent' initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className='bg-accent/60 rounded-xl border p-5'>
              <MailCheck className='text-primary size-6' />
              <p className='mt-3 font-medium'>Revisa tu correo</p>
              <p className='text-muted-foreground mt-1 text-sm'>
                Si <span className='text-foreground'>{sentTo}</span> tiene una cuenta, te llegará un enlace válido por 1 hora.
                Revisa también la carpeta de spam.
              </p>
            </motion.div>
            )}
      </AnimatePresence>
    </AuthShell>
  )
}
