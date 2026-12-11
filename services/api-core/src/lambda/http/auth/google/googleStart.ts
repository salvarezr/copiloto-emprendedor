import { AppError, env, httpHandler, logger } from '@copiloto/backend-shared'
import { GoogleAuthLogic } from '../../../../businessLogic/GoogleAuthLogic'

// GET /auth/google/start?next=/app → redirige a Google (o al simulador local).
export const handler = httpHandler(async (req) => {
  try {
    const { url, cookie } = await GoogleAuthLogic.start(req.query.next)
    return { redirect: url, cookies: [cookie] }
  } catch (err) {
    const code = err instanceof AppError ? err.code : 'google_error'
    if (!(err instanceof AppError)) logger.error('No se pudo iniciar el ingreso con Google', { err })
    return { redirect: `${env.appUrl}/ingresar?error=${code}` }
  }
}, { auth: 'public' })
