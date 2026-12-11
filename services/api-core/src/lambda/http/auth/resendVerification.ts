import { httpHandler, requireUser } from '@copiloto/backend-shared'
import { AuthLogic } from '../../../businessLogic/AuthLogic'

export const handler = httpHandler(async (req) => {
  const { alreadyVerified } = await AuthLogic.resendVerification(requireUser(req).id)
  return {
    body: {
      ok: true,
      alreadyVerified,
      message: alreadyVerified ? 'Tu correo ya está confirmado.' : 'Te enviamos un nuevo enlace de confirmación.'
    }
  }
})
