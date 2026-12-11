import { httpHandler, parseInput } from '@copiloto/backend-shared'
import { AuthLogic } from '../../../businessLogic/AuthLogic'
import { forgotPasswordSchema } from '../../../interfaces/auth'
import { contextFrom } from '../context'

export const handler = httpHandler(async (req) => {
  const { email } = parseInput(forgotPasswordSchema, req.body)
  await AuthLogic.requestPasswordReset(email, contextFrom(req))
  // Misma respuesta exista o no la cuenta.
  return { body: { ok: true, message: 'Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña.' } }
}, { auth: 'public' })
