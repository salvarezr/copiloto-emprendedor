import { AppError, buildSessionCookies, env, httpHandler, logger } from '@copiloto/backend-shared'
import { GoogleAuthLogic, OAUTH_COOKIE, clearOAuthCookie } from '../../../../businessLogic/GoogleAuthLogic'
import { contextFrom } from '../../context'

// GET /auth/google/callback?code&state → abre sesión y vuelve a la app.
// Siempre responde con redirección: el usuario llega aquí navegando, no desde fetch.
export const handler = httpHandler(async (req) => {
  try {
    const { session, next, outcome } = await GoogleAuthLogic.callback(
      { code: req.query.code, state: req.query.state, error: req.query.error },
      req.cookies[OAUTH_COOKIE],
      contextFrom(req)
    )
    const target = outcome === 'registro' ? `${next}${next.includes('?') ? '&' : '?'}bienvenida=1` : next
    return { redirect: `${env.appUrl}${target}`, cookies: [...buildSessionCookies(session), clearOAuthCookie()] }
  } catch (err) {
    const code = err instanceof AppError ? err.code : 'google_error'
    if (!(err instanceof AppError)) logger.error('Falló el ingreso con Google', { err })
    return { redirect: `${env.appUrl}/ingresar?error=${code}`, cookies: [clearOAuthCookie()] }
  }
}, { auth: 'public' })
