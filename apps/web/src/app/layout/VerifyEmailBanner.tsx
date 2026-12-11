import { useMutation, useQueryClient } from '@tanstack/react-query'
import { MailWarning } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { meQueryKey, useCurrentUser } from '@/features/auth/useAuth'
import { authApi } from '@/services/auth'
import type { ApiError } from '@/services/http'

export function VerifyEmailBanner () {
  const user = useCurrentUser()
  const queryClient = useQueryClient()
  const resend = useMutation<{ message: string }, ApiError>({
    mutationFn: authApi.resendVerification,
    onSuccess: ({ message }) => {
      toast.success(message)
      void queryClient.invalidateQueries({ queryKey: meQueryKey })
    },
    onError: error => toast.error(error.message)
  })

  if (user.emailVerified) return null

  return (
    <div className='border-b bg-amber-50 px-4 py-2.5 text-sm text-amber-900 sm:px-8'>
      <div className='mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-1'>
        <MailWarning className='size-4 shrink-0' />
        <span>Confirma tu correo <strong>{user.email}</strong> para usar el copiloto.</span>
        <Button variant='link' size='sm' className='h-auto p-0 text-amber-900 underline' disabled={resend.isPending} onClick={() => resend.mutate()}>
          Reenviar correo
        </Button>
      </div>
    </div>
  )
}
