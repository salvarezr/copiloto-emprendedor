import { REFRESH_COOKIE, audit, clearSessionCookies, httpHandler } from '@copiloto/backend-shared'
import { AuthLogic } from '../../../businessLogic/AuthLogic'

export const handler = httpHandler(async (req) => {
  await AuthLogic.logout(req.cookies[REFRESH_COOKIE])
  if (req.user !== null) await audit({ userId: req.user.id, actor: 'usuario', action: 'auth.salida', ip: req.ip })
  return { body: { ok: true }, cookies: clearSessionCookies() }
}, { auth: 'public' })
