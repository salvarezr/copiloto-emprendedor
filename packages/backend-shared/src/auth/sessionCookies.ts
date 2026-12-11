import { env } from '../config/env'
import { serializeCookie } from '../http/cookies'
import { ACCESS_TOKEN_TTL_SECONDS } from './jwt'

export const ACCESS_COOKIE = 'ce_at'
export const REFRESH_COOKIE = 'ce_rt'

export interface SessionTokens {
  accessToken: string
  refreshToken: string
  refreshExpiresAt: Date
}

export function buildSessionCookies (session: SessionTokens): string[] {
  const secure = !env.isLocal
  return [
    serializeCookie(ACCESS_COOKIE, session.accessToken, { maxAgeSeconds: ACCESS_TOKEN_TTL_SECONDS, path: '/', secure }),
    serializeCookie(REFRESH_COOKIE, session.refreshToken, {
      maxAgeSeconds: (session.refreshExpiresAt.getTime() - Date.now()) / 1000,
      path: env.refreshCookiePath,
      secure
    })
  ]
}

export function clearSessionCookies (): string[] {
  const secure = !env.isLocal
  return [
    serializeCookie(ACCESS_COOKIE, '', { maxAgeSeconds: 0, path: '/', secure }),
    serializeCookie(REFRESH_COOKIE, '', { maxAgeSeconds: 0, path: env.refreshCookiePath, secure })
  ]
}
