import { httpHandler, parseInput } from '@copiloto/backend-shared'
import { AuthLogic } from '../../../businessLogic/AuthLogic'
import { verifyEmailSchema } from '../../../interfaces/auth'
import { contextFrom } from '../context'

export const handler = httpHandler(async (req) => {
  const { token } = parseInput(verifyEmailSchema, req.body)
  await AuthLogic.verifyEmail(token, contextFrom(req))
  return { body: { ok: true, message: '¡Correo confirmado!' } }
}, { auth: 'public' })
