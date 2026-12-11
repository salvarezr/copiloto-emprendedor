import { clearSessionCookies, httpHandler, parseInput } from '@copiloto/backend-shared'
import { AuthLogic } from '../../../businessLogic/AuthLogic'
import { resetPasswordSchema } from '../../../interfaces/auth'
import { contextFrom } from '../context'

export const handler = httpHandler(async (req) => {
  const { token, password } = parseInput(resetPasswordSchema, req.body)
  await AuthLogic.resetPassword(token, password, contextFrom(req))
  return { body: { ok: true, message: 'Listo, tu contraseña fue cambiada. Ingresa con la nueva.' }, cookies: clearSessionCookies() }
}, { auth: 'public' })
