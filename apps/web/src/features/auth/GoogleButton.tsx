import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { safeNext } from '@/lib/utils'

function GoogleIcon () {
  return (
    <svg viewBox='0 0 48 48' className='size-[18px]' aria-hidden='true'>
      <path fill='#FFC107' d='M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z' />
      <path fill='#FF3D00' d='m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z' />
      <path fill='#4CAF50' d='M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z' />
      <path fill='#1976D2' d='M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z' />
    </svg>
  )
}

/**
 * Navega (no fetch) al backend, que redirige a Google — o al simulador local
 * mientras GOOGLE_AUTH_MODE=mock — y vuelve con la sesión abierta.
 */
export function GoogleButton ({ next, label = 'Continuar con Google' }: { next?: string | null, label?: string }) {
  const [leaving, setLeaving] = useState(false)
  const href = `/api/core/auth/google/start?next=${encodeURIComponent(safeNext(next ?? null))}`

  return (
    <Button asChild variant='outline' size='lg' className='w-full'>
      <a href={href} onClick={() => setLeaving(true)} aria-disabled={leaving}>
        {leaving ? <Loader2 className='animate-spin' /> : <GoogleIcon />}
        {label}
      </a>
    </Button>
  )
}

export function OrDivider ({ text = 'o con tu correo' }: { text?: string }) {
  return (
    <div className='text-muted-foreground my-6 flex items-center gap-3 text-xs'>
      <span className='bg-border h-px flex-1' />
      {text}
      <span className='bg-border h-px flex-1' />
    </div>
  )
}

/** Mensajes para los ?error=… con que vuelve el flujo de Google. */
export const GOOGLE_ERRORS: Record<string, string> = {
  google_cancelado: 'Cancelaste el ingreso con Google. Puedes intentarlo de nuevo cuando quieras.',
  google_estado_invalido: 'El ingreso con Google expiró o se interrumpió. Inténtalo de nuevo.',
  google_no_verificado: 'Tu correo de Google no está verificado. Verifícalo en Google o crea tu cuenta con correo y contraseña.',
  google_deshabilitado: 'El ingreso con Google no está disponible en este momento.',
  google_error: 'No pudimos ingresar con Google. Inténtalo de nuevo en unos minutos.'
}
