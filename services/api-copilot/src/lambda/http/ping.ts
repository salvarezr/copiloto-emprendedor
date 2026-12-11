import { httpHandler, requireUser } from '@copiloto/backend-shared'

// Comprueba que la sesión emitida por api-core sirve en otro servicio.
export const handler = httpHandler(async (req) => {
  const user = requireUser(req)
  return { body: { ok: true, user: user.publicId, message: 'El copiloto se habilita en la etapa S3.' } }
})
