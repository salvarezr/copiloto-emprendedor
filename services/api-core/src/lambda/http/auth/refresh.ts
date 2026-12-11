import { AppError, REFRESH_COOKIE, buildSessionCookies, clearSessionCookies, httpHandler } from '@copiloto/backend-shared'
import { AuthLogic } from '../../../businessLogic/AuthLogic'
import { contextFrom } from '../context'

export const handler = httpHandler(async (req) => {
  try {
    const { user, session } = await AuthLogic.refresh(req.cookies[REFRESH_COOKIE], contextFrom(req))
    return { body: { user }, cookies: buildSessionCookies(session) }
  } catch (err) {
    // Sesión inválida: además de responder 401, limpiar las cookies del navegador.
    if (err instanceof AppError && err.status === 401) {
      return { status: 401, body: { error: { code: err.code, message: err.message } }, cookies: clearSessionCookies() }
    }
    throw err
  }
}, { auth: 'public' })
